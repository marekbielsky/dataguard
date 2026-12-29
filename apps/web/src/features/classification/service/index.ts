import { randomUUID } from "node:crypto";
import type { CatalogVersion } from "../../catalog/contract.ts";
import type { Inspection } from "../../inspection/contract.ts";
import { aliases, classifyColumns, type ColumnInput } from "../provider/index.ts";

type Provider = typeof classifyColumns;
type State =
  | Awaited<ReturnType<Provider>>
  | { status: "NOT_REQUESTED" | "PROCESSING" }
  | { status: "FAILED"; code: "REPORT_MISSING" | "COLUMN_LIMIT" | "CAPACITY" };
export type Analysis = State & {
  datasetVersionId: string;
  analysisId?: string;
  createdAt?: string;
  rulesVersion?: string;
};
type Ports = {
  version: (id: string) => CatalogVersion | null;
  inspection: (id: string) => Inspection | null;
  classify: Provider;
};

export function createService(ports: Ports, limit = 20) {
  const records = new Map<string, Analysis>();
  function get(id: string): Analysis | null {
    if (!ports.version(id)) return null;
    return structuredClone(records.get(id) ?? { datasetVersionId: id, status: "NOT_REQUESTED" });
  }
  async function start(id: string, enabled: boolean): Promise<Analysis | null> {
    const version = ports.version(id);
    if (!version || version.datasetVersionId !== id) return null;
    const previous = records.get(id);
    if (previous?.status === "PROCESSING" || previous?.status === "COMPLETED")
      return structuredClone(previous);
    if (!enabled) return { datasetVersionId: id, status: "DISABLED" };
    if (version.headers.length > 20)
      return { datasetVersionId: id, status: "FAILED", code: "COLUMN_LIMIT" };
    const inspection = ports.inspection(version.inspectionId);
    const profiles = inspection?.report.analysis?.profiles;
    if (
      inspection?.id !== version.inspectionId ||
      !profiles ||
      profiles.length !== version.headers.length ||
      profiles.some((p, i) => p.column !== version.headers[i])
    )
      return { datasetVersionId: id, status: "FAILED", code: "REPORT_MISSING" };
    if (!previous && records.size >= limit) {
      const evict = [...records].find(([, v]) => v.status !== "PROCESSING");
      if (!evict) return { datasetVersionId: id, status: "FAILED", code: "CAPACITY" };
      records.delete(evict[0]);
    }
    const input: ColumnInput[] = profiles.map(({ column, format }, i) => ({
      id: "c" + (i + 1),
      format,
      alias: aliases.find((a) => a === column.trim().toUpperCase()) ?? "UNKNOWN",
    }));
    const metadata = {
      datasetVersionId: id,
      analysisId: randomUUID(),
      createdAt: new Date().toISOString(),
      rulesVersion: "1",
    };
    records.set(id, { ...metadata, status: "PROCESSING" });
    let result: Awaited<ReturnType<Provider>>;
    try {
      result = await ports.classify(input);
    } catch {
      result = { status: "FAILED", code: "UNAVAILABLE" };
    }
    const record = { ...metadata, ...result };
    records.set(id, record);
    return structuredClone(record);
  }
  return { get, start };
}

export function localOperator(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return (
    process.env.NODE_ENV === "development" &&
    process.env.DATAGUARD_LOCAL_AI === "1" &&
    !process.env.CI &&
    !!host &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    origin === "http://" + host &&
    request.headers.get("sec-fetch-site") === "same-origin" &&
    (!request.headers.has("x-forwarded-host") ||
      request.headers.get("x-forwarded-host") === host) &&
    request.headers.get("x-dataguard-confirm") === "classify"
  );
}
