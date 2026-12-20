import { KEY_COLUMN, MAX_FILE_BYTES, type InspectionApiResponse, type QualityReport } from "../contract";
import { profileColumns } from "../analysis/profile";
import { parseCsv } from "../import/parse-csv";
import { assessQuality } from "../quality/assess-quality";
import { buildRecommendations } from "../recommendations/build-recommendations";
import { getInspectionStore } from "./inspection-store";

/**
 * CHECK-57 / PR #14: pełny przepływ inspekcji jednego pliku CSV.
 *
 * plik → UTF-8 → parseCsv (CHECK-59) → assessQuality (CHECK-60)
 *      → profileColumns (PR #14) → buildRecommendations (CHECK-61)
 *      → store.save (CHECK-62)
 *
 * Błąd wejścia kończy obsługę przed profilowaniem i zapisem.
 * Profil nie zmienia issues ani recommendations.
 */
export async function runInspection(file: File): Promise<InspectionApiResponse> {
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  let text: string;
  try {
    // `fatal: true` odrzuca niepoprawne sekwencje zamiast podmieniać je na U+FFFD.
    // BOM zostaje w tekście; usuwa go parser.
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { ok: false, code: "INVALID_ENCODING" };
  }

  const parsed = parseCsv(text);
  if (!parsed.ok) {
    return parsed.record === undefined
      ? { ok: false, code: parsed.code }
      : { ok: false, code: parsed.code, record: parsed.record };
  }

  const quality = assessQuality(parsed.dataset, KEY_COLUMN);
  const profiles = profileColumns(parsed.dataset);
  const report: QualityReport = {
    ...quality,
    analysis: { profiles },
  };
  const recommendations = buildRecommendations(report.issues);

  const saved = getInspectionStore().save({
    filename: file.name || "plik.csv",
    report,
    recommendations,
  });

  return saved.ok ? { ok: true, inspection: saved.inspection } : { ok: false, code: saved.code };
}
