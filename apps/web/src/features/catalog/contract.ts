/**
 * DataGuard — Sprint 3, PR #15
 * Publiczny kontrakt katalogu zbiorów i wersji.
 */
import type { Metric } from "@/features/inspection/contract";
import type { Contact } from "@/features/inspection/analysis/contacts";

export type { Metric, Contact };

export type DatasetVisibility = "RESTRICTED" | "CATALOG";
export type PersonalDataStatus = "UNDETERMINED" | "YES" | "NO";

export type CatalogDataset = {
  datasetId: string;
  ownerId: string;
  createdAt: string;
  latestVersionId: string;
};

export type CatalogVersion = {
  datasetVersionId: string;
  datasetId: string;
  version: number;
  name: string;
  description: string;
  declaredOrigin: string;
  processingDescription: string;
  ownerId: string;
  stewardId: string;
  visibility: DatasetVisibility;
  personalDataStatus: PersonalDataStatus;
  createdAt: string;
  inspectionId: string;
  filename: string;
  headers: string[];
  rowCount: number;
  columnCount: number;
  quality: { completeness: Metric; uniqueness: Metric };
  contacts: Contact[];
  aiStatus: "NOT_REQUESTED";
};

export type CatalogErrorCode =
  | "INVALID_INPUT"
  | "FILE_TOO_LARGE"
  | "INVALID_ENCODING"
  | "EMPTY_FILE"
  | "INVALID_HEADER"
  | "BAD_CSV"
  | "ROW_WIDTH"
  | "NO_ROWS"
  | "NOT_FOUND"
  | "ID_COLLISION"
  | "CAPACITY";

export type CatalogError = {
  ok: false;
  code: CatalogErrorCode;
  record?: number;
  field?: string;
};

export type CatalogListResponse =
  | { ok: true; datasets: { dataset: CatalogDataset; latestVersion: CatalogVersion }[] }
  | CatalogError;

export type CatalogDatasetResponse =
  | { ok: true; dataset: CatalogDataset; versions: CatalogVersion[] }
  | CatalogError;

export type CatalogVersionResponse =
  | { ok: true; version: CatalogVersion }
  | CatalogError;

export type CatalogRegisterResponse =
  | { ok: true; dataset: CatalogDataset; version: CatalogVersion }
  | CatalogError;

/** Limity długości pól deklaratywnych. */
export const LIMITS = {
  id: 120,
  name: 120,
  text: 2000,
} as const;

export const VISIBILITY_VALUES: readonly DatasetVisibility[] = ["RESTRICTED", "CATALOG"];
export const PERSONAL_DATA_VALUES: readonly PersonalDataStatus[] = [
  "UNDETERMINED",
  "YES",
  "NO",
];
