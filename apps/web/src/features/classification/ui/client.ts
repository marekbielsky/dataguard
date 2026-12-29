import type { Analysis } from "../service/index.ts";
export async function loadAnalysis(
  versionId: string,
  method: "POST" | "GET",
  signal: AbortSignal,
  transport = fetch,
): Promise<Analysis> {
  const response = await transport("/api/classifications/" + encodeURIComponent(versionId), {
    method,
    signal,
    cache: "no-store",
    headers: method === "POST" ? { "X-DataGuard-Confirm": "classify" } : {},
  });
  if (!response.ok) throw Error("UNAVAILABLE");
  const result: Analysis = await response.json();
  if (result.datasetVersionId !== versionId) throw Error("VERSION_MISMATCH");
  return result;
}
