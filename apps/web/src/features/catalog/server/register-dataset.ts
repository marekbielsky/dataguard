/**
 * PR #15 / S3: rejestracja zbioru / nowej wersji.
 * Jedno parsowanie i analiza przez analyzeInspectionFile → zapis inspekcji + katalog.
 */
import { MAX_FILE_BYTES } from "../../inspection/contract.ts";
import { analyzeInspectionFile } from "../../inspection/server/analyze-inspection.ts";
import { getInspectionStore } from "../../inspection/server/inspection-store.ts";

import type { CatalogError, CatalogRegisterResponse } from "../contract.ts";
import { getCatalogStore } from "./catalog-store.ts";
import { validateCatalogForm } from "./validate-metadata.ts";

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

  const analyzed = await analyzeInspectionFile(file);
  if (!analyzed.ok) {
    return analyzed.record === undefined
      ? { ok: false, code: analyzed.code as CatalogError["code"] }
      : { ok: false, code: analyzed.code as CatalogError["code"], record: analyzed.record };
  }

  const { dataset, report, recommendations, analysis } = analyzed.analyzed;

  const savedInspection = getInspectionStore().save({
    filename: file.name || "plik.csv",
    report,
    recommendations,
  });
  if (!savedInspection.ok) {
    return { ok: false, code: savedInspection.code };
  }

  const inspection = savedInspection.inspection;
  const latest = previous?.versions[0];
  const visibility = meta.visibility ?? latest?.visibility ?? "RESTRICTED";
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
    headers: [...dataset.headers],
    rowCount: report.rowCount,
    columnCount: dataset.headers.length,
    quality: {
      completeness: { ...report.completeness },
      uniqueness: { ...report.uniqueness },
    },
    contacts: (analysis.contacts ?? []).map((c) => ({
      column: c.column,
      label: c.label,
      matched: c.matched,
      total: c.total,
      headerMatch: c.headerMatch,
      score: c.score,
    })),
  });

  if (!saved.ok) {
    // Inspekcja już zapisana — brak transakcji między magazynami (udokumentowane).
    return saved.field
      ? { ok: false, code: saved.code, field: saved.field }
      : { ok: false, code: saved.code };
  }

  return { ok: true, dataset: saved.dataset, version: saved.version };
}
