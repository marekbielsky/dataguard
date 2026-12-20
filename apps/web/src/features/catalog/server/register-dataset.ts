/**
 * PR #15: rejestracja zbioru / nowej wersji.
 *
 * metadane → parseCsv → classifyContacts → runInspection(file) → catalog.save
 * Dwukrotne parsowanie (tutaj + w runInspection) jest dopuszczalne do 256 KiB.
 */
import { MAX_FILE_BYTES } from "@/features/inspection/contract";
import { parseCsv } from "@/features/inspection/import/parse-csv";
import { classifyContacts } from "@/features/inspection/analysis/contacts";
import { runInspection } from "@/features/inspection/server/run-inspection";

import type { CatalogError, CatalogRegisterResponse } from "../contract";
import { getCatalogStore } from "./catalog-store";
import { validateCatalogForm } from "./validate-metadata";

function isCatalogError(value: unknown): value is CatalogError {
  return (
    typeof value === "object" &&
    value !== null &&
    "ok" in value &&
    (value as { ok: unknown }).ok === false
  );
}

export async function registerDataset(form: FormData): Promise<CatalogRegisterResponse> {
  const metaOrError = validateCatalogForm(form);
  if (isCatalogError(metaOrError)) return metaOrError;
  const meta = metaOrError;

  const file = form.get("file");
  if (!(file instanceof File)) {
    return { ok: false, code: "INVALID_INPUT", field: "file" };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  const store = getCatalogStore();

  // Walidacja datasetId / ownerId przed analizą.
  let previous = null as ReturnType<typeof store.getDataset>;
  if (meta.datasetId) {
    previous = store.getDataset(meta.datasetId);
    if (!previous) {
      return { ok: false, code: "NOT_FOUND", field: "datasetId" };
    }
    if (meta.ownerId !== undefined && meta.ownerId !== previous.dataset.ownerId) {
      return { ok: false, code: "INVALID_INPUT", field: "ownerId" };
    }
  }

  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { ok: false, code: "INVALID_ENCODING" };
  }

  const parsed = parseCsv(text);
  if (!parsed.ok) {
    const err: CatalogError =
      parsed.record === undefined
        ? { ok: false, code: parsed.code }
        : { ok: false, code: parsed.code, record: parsed.record };
    return err;
  }

  const contacts = classifyContacts(parsed.dataset);

  // runInspection parsuje ponownie ten sam File (izolacja PR-ów).
  const inspectionResult = await runInspection(file);
  if (!inspectionResult.ok) {
    return inspectionResult.record === undefined
      ? { ok: false, code: inspectionResult.code }
      : { ok: false, code: inspectionResult.code, record: inspectionResult.record };
  }

  const inspection = inspectionResult.inspection;
  const latest = previous?.versions[0];
  const visibility =
    meta.visibility ?? latest?.visibility ?? "RESTRICTED";
  const personalDataStatus =
    meta.personalDataStatus ?? latest?.personalDataStatus ?? "UNDETERMINED";
  const ownerId = previous ? previous.dataset.ownerId : (meta.ownerId as string);

  const saved = store.saveVersion({
    datasetId: meta.datasetId,
    name: meta.name,
    description: meta.description,
    declaredOrigin: meta.declaredOrigin,
    processingDescription: meta.processingDescription,
    ownerId,
    stewardId: meta.stewardId,
    visibility,
    personalDataStatus,
    inspectionId: inspection.id,
    filename: file.name || "plik.csv",
    headers: [...parsed.dataset.headers],
    rowCount: inspection.report.rowCount,
    columnCount: parsed.dataset.headers.length,
    quality: {
      completeness: {
        numerator: inspection.report.completeness.numerator,
        denominator: inspection.report.completeness.denominator,
        ratio: inspection.report.completeness.ratio,
      },
      uniqueness: {
        numerator: inspection.report.uniqueness.numerator,
        denominator: inspection.report.uniqueness.denominator,
        ratio: inspection.report.uniqueness.ratio,
      },
    },
    contacts,
  });

  if (!saved.ok) {
    // Inspekcja mogła się zapisać; brak atomowości między magazynami — bez sukcesu katalogu.
    return saved.field
      ? { ok: false, code: saved.code, field: saved.field }
      : { ok: false, code: saved.code };
  }

  return { ok: true, dataset: saved.dataset, version: saved.version };
}
