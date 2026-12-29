/**
 * DataGuard — Sprint 2, CHECK-57 / Sprint 3, PR #14
 * Wspólny kontrakt modułu inspekcji CSV.
 *
 * Jedno źródło typów dla parsera (CHECK-59), oceny jakości (CHECK-60),
 * zaleceń (CHECK-61), magazynu (CHECK-62), profilowania kolumn (PR #14),
 * tras API i UI.
 * Wcześniej każdy moduł deklarował te typy u siebie.
 */

import type { Profile } from "./analysis/profile";
import type { Contact } from "./analysis/contacts";
import type { Pairs } from "./analysis/similarity";

/** Wynik parsowania CSV: przycięte nagłówki i surowe wiersze danych. */
export type Dataset = {
  headers: string[];
  rows: string[][];
};

export type IssueCode = "MISSING_VALUE" | "DUPLICATE_KEY" | "MISSING_KEY_COLUMN";

/** `records` to numery rekordów CSV liczone od 1 (rekord 1 = nagłówek). */
export type QualityIssue = { code: IssueCode; column: string; records: number[] };

export type Metric = { numerator: number; denominator: number; ratio: number | null };

/** Wynik IQR dla jednej kolumny NUMBER (numery rekordów CSV). */
export type IqrColumnResult = {
  column: string;
  status: "TOO_FEW" | "ZERO_IQR" | "OK" | "SKIPPED";
  q1: number | null;
  q3: number | null;
  lower: number | null;
  upper: number | null;
  /** Numery rekordów CSV (header = 1). */
  outlierRecords: number[];
  sampleSize: number;
};

/** Opcjonalna sekcja analizy — nowe raporty po integracji S3. */
export type QualityAnalysis = {
  profiles: Profile[];
  /** Obecne w raportach po integracji S3. */
  contacts?: Contact[];
  iqr?: IqrColumnResult[];
  /** Maks. 3 kolumny TEXT (kolejność nagłówków). */
  similarity?: Pairs[];
};

export type QualityReport = {
  dimensions?: import("./quality/dimensions").Dimensions;
  rowCount: number;
  completeness: Metric;
  uniqueness: Metric;
  issues: QualityIssue[];
  /** Profil formatów kolumn; brak w starszych zapisach bez analysis. */
  analysis?: QualityAnalysis;
};

export type Recommendation = QualityIssue & { action: string };

export type InspectionDraft = {
  filename: string;
  report: QualityReport;
  recommendations: Recommendation[];
};

export type Inspection = InspectionDraft & { id: string; createdAt: string };

/** Błędy składni i struktury CSV (CHECK-59). */
export type CsvErrorCode = "EMPTY_FILE" | "INVALID_HEADER" | "BAD_CSV" | "ROW_WIDTH" | "NO_ROWS";

/** Błędy warstwy HTTP i zapisu. */
export type ApiErrorCode =
  "INVALID_INPUT" | "FILE_TOO_LARGE" | "INVALID_ENCODING" | "NOT_FOUND" | "ID_COLLISION";

export type InspectionErrorCode = CsvErrorCode | ApiErrorCode;

/** Odpowiedź `POST /api/inspections` i `GET /api/inspections/{id}`. */
export type InspectionApiResponse =
  { ok: true; inspection: Inspection } | { ok: false; code: InspectionErrorCode; record?: number };

/** Kolumna klucza używana przy ocenie unikalności. */
export const KEY_COLUMN = "id";

/** Limit rozmiaru przesyłanego pliku: 256 KiB. */
export const MAX_FILE_BYTES = 256 * 1024;
