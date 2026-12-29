import { dimensions } from "../quality/dimensions.ts";
/**
 * Wspólny use case inspekcji CSV (integracja S3).
 * Jeden odczyt File → decode → parse → analizy bez mutacji Dataset.
 */
import {
  KEY_COLUMN,
  MAX_FILE_BYTES,
  type Dataset,
  type InspectionApiResponse,
  type IqrColumnResult,
  type QualityAnalysis,
  type QualityReport,
} from "../contract.ts";
import { profileColumns, type Format } from "../analysis/profile/index.ts";
import { classifyContacts } from "../analysis/contacts/index.ts";
import { calculateIqr } from "../analysis/iqr/calculate-iqr.ts";
import { findSimilar, type Pairs } from "../analysis/similarity/index.ts";
import { parseCsv } from "../import/parse-csv.ts";
import { assessQuality } from "../quality/assess-quality.ts";
import { buildRecommendations } from "../recommendations/build-recommendations.ts";
import { getInspectionStore } from "./inspection-store.ts";

const NUMBER_RE = /^-?[0-9]+(?:\.[0-9]+)?$/;
const MAX_SIMILARITY_COLUMNS = 3;

function isFiniteNumberCell(raw: string): boolean {
  const value = raw.trim();
  return NUMBER_RE.test(value) && Number.isFinite(Number(value));
}

function buildIqr(
  data: Dataset,
  profiles: { column: string; format: Format }[],
): IqrColumnResult[] {
  const out: IqrColumnResult[] = [];
  for (const profile of profiles) {
    if (profile.format !== "NUMBER") continue;
    const colIndex = data.headers.indexOf(profile.column);
    if (colIndex < 0) continue;

    const values: number[] = [];
    const recordOfValue: number[] = [];
    data.rows.forEach((row, rowIndex) => {
      const cell = row[colIndex] ?? "";
      if (!isFiniteNumberCell(cell)) return;
      values.push(Number(cell.trim()));
      recordOfValue.push(rowIndex + 2);
    });

    if (values.length === 0) {
      out.push({
        column: profile.column,
        status: "SKIPPED",
        q1: null,
        q3: null,
        lower: null,
        upper: null,
        outlierRecords: [],
        sampleSize: 0,
      });
      continue;
    }

    try {
      const r = calculateIqr(values);
      const outlierRecords =
        r.status === "OK"
          ? r.outlierIndices.map((i) => recordOfValue[i]).filter((n) => n !== undefined)
          : [];
      out.push({
        column: profile.column,
        status: r.status,
        q1: r.q1,
        q3: r.q3,
        lower: r.lower,
        upper: r.upper,
        outlierRecords,
        sampleSize: values.length,
      });
    } catch {
      out.push({
        column: profile.column,
        status: "SKIPPED",
        q1: null,
        q3: null,
        lower: null,
        upper: null,
        outlierRecords: [],
        sampleSize: values.length,
      });
    }
  }
  return out;
}

function buildSimilarity(data: Dataset, profiles: { column: string; format: Format }[]): Pairs[] {
  const textCols = profiles.filter((p) => p.format === "TEXT").map((p) => p.column);
  const chosen = textCols.slice(0, MAX_SIMILARITY_COLUMNS);
  const out: Pairs[] = [];
  for (const column of chosen) {
    try {
      out.push(findSimilar(data, column));
    } catch {
      // INVALID_COLUMN etc. — pomiń
    }
  }
  return out;
}

export type AnalyzedInspection = {
  dataset: Dataset;
  report: QualityReport;
  recommendations: ReturnType<typeof buildRecommendations>;
  analysis: QualityAnalysis;
};

export type AnalyzeFileResult =
  { ok: true; analyzed: AnalyzedInspection } | { ok: false; code: string; record?: number };

/** Dekoduj + parse + analizy. Bez zapisu do magazynu. */
export async function analyzeInspectionFile(file: File): Promise<AnalyzeFileResult> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > MAX_FILE_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };

  let text: string;
  try {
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

  const dataset = parsed.dataset;
  const quality = assessQuality(dataset, KEY_COLUMN);
  const profiles = profileColumns(dataset);
  const contacts = classifyContacts(dataset);
  const iqr = buildIqr(dataset, profiles);
  const similarity = buildSimilarity(dataset, profiles);
  const analysis: QualityAnalysis = { profiles, contacts, iqr, similarity };
  const report: QualityReport = {
    ...quality,
    analysis,
    dimensions: dimensions(dataset, quality, new Date()),
  };
  const recommendations = buildRecommendations(report.issues);

  return {
    ok: true,
    analyzed: { dataset, report, recommendations, analysis },
  };
}

/** Pełny przepływ z zapisem do magazynu inspekcji. */
export async function runInspection(file: File): Promise<InspectionApiResponse> {
  const result = await analyzeInspectionFile(file);
  if (!result.ok) {
    return result.record === undefined
      ? { ok: false, code: result.code as never }
      : { ok: false, code: result.code as never, record: result.record };
  }

  const saved = getInspectionStore().save({
    filename: file.name || "plik.csv",
    report: result.analyzed.report,
    recommendations: result.analyzed.recommendations,
  });

  return saved.ok ? { ok: true, inspection: saved.inspection } : { ok: false, code: saved.code };
}
