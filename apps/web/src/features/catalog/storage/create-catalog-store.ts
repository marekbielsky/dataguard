/**
 * PR #15: magazyn katalogu w pamięci procesu.
 * Głębokie kopie pól kontraktu; bez File, rows i wartości komórek.
 */
import type {
  CatalogDataset,
  CatalogVersion,
  DatasetVisibility,
  PersonalDataStatus,
} from "../contract.ts";
import type { Contact } from "../../inspection/analysis/contacts/index.ts";
import type { Metric } from "../../inspection/contract.ts";

export type CatalogStoreOptions = {
  nextId: () => string;
  now: () => string;
  /** Opcjonalny twardy limit wersji w procesie; po osiągnięciu — CAPACITY. */
  maxVersions?: number;
};

export type NewVersionInput = {
  datasetId?: string;
  name: string;
  description: string;
  declaredOrigin: string;
  processingDescription: string;
  ownerId: string;
  stewardId: string;
  visibility: DatasetVisibility;
  personalDataStatus: PersonalDataStatus;
  inspectionId: string;
  filename: string;
  headers: string[];
  rowCount: number;
  columnCount: number;
  quality: { completeness: Metric; uniqueness: Metric };
  contacts: Contact[];
};

export type SaveVersionResult =
  | { ok: true; dataset: CatalogDataset; version: CatalogVersion }
  | {
      ok: false;
      code: "NOT_FOUND" | "ID_COLLISION" | "CAPACITY" | "INVALID_INPUT";
      field?: string;
    };

export type CatalogStore = {
  list(): { dataset: CatalogDataset; latestVersion: CatalogVersion }[];
  getDataset(datasetId: string): { dataset: CatalogDataset; versions: CatalogVersion[] } | null;
  getVersion(datasetVersionId: string): CatalogVersion | null;
  saveVersion(input: NewVersionInput): SaveVersionResult;
};

const copyMetric = ({ numerator, denominator, ratio }: Metric): Metric => ({
  numerator,
  denominator,
  ratio,
});

const copyContact = ({ column, label, matched, total, headerMatch, score }: Contact): Contact => ({
  column,
  label,
  matched,
  total,
  headerMatch,
  score,
});

const copyVersion = (v: CatalogVersion): CatalogVersion => ({
  datasetVersionId: v.datasetVersionId,
  datasetId: v.datasetId,
  version: v.version,
  name: v.name,
  description: v.description,
  declaredOrigin: v.declaredOrigin,
  processingDescription: v.processingDescription,
  ownerId: v.ownerId,
  stewardId: v.stewardId,
  visibility: v.visibility,
  personalDataStatus: v.personalDataStatus,
  createdAt: v.createdAt,
  inspectionId: v.inspectionId,
  filename: v.filename,
  headers: [...v.headers],
  rowCount: v.rowCount,
  columnCount: v.columnCount,
  quality: {
    completeness: copyMetric(v.quality.completeness),
    uniqueness: copyMetric(v.quality.uniqueness),
  },
  contacts: v.contacts.map(copyContact),
  aiStatus: "NOT_REQUESTED",
});

const copyDataset = (d: CatalogDataset): CatalogDataset => ({
  datasetId: d.datasetId,
  ownerId: d.ownerId,
  createdAt: d.createdAt,
  latestVersionId: d.latestVersionId,
});

export function createCatalogStore({
  nextId,
  now,
  maxVersions = 500,
}: CatalogStoreOptions): CatalogStore {
  const datasets = new Map<string, CatalogDataset>();
  /** datasetId → wersje w kolejności rosnącej (1, 2, …) */
  const versionsByDataset = new Map<string, CatalogVersion[]>();
  const versionsById = new Map<string, CatalogVersion>();

  return {
    list() {
      const out: { dataset: CatalogDataset; latestVersion: CatalogVersion }[] = [];
      for (const dataset of datasets.values()) {
        const latest = versionsById.get(dataset.latestVersionId);
        if (!latest) continue;
        out.push({
          dataset: copyDataset(dataset),
          latestVersion: copyVersion(latest),
        });
      }
      return out;
    },

    getDataset(datasetId) {
      const dataset = datasets.get(datasetId);
      if (!dataset) return null;
      const versions = versionsByDataset.get(datasetId) ?? [];
      // Najnowsza pierwsza.
      const ordered = [...versions].reverse().map(copyVersion);
      return { dataset: copyDataset(dataset), versions: ordered };
    },

    getVersion(datasetVersionId) {
      const version = versionsById.get(datasetVersionId);
      return version ? copyVersion(version) : null;
    },

    saveVersion(input) {
      if (versionsById.size >= maxVersions) {
        return { ok: false, code: "CAPACITY" };
      }

      const datasetVersionId = nextId();
      if (versionsById.has(datasetVersionId) || datasets.has(datasetVersionId)) {
        return { ok: false, code: "ID_COLLISION" };
      }

      const createdAt = now();
      let dataset: CatalogDataset;
      let versionNumber: number;

      if (input.datasetId) {
        const existing = datasets.get(input.datasetId);
        if (!existing) return { ok: false, code: "NOT_FOUND", field: "datasetId" };
        if (input.ownerId !== existing.ownerId) {
          return { ok: false, code: "INVALID_INPUT", field: "ownerId" };
        }
        const list = versionsByDataset.get(input.datasetId) ?? [];
        versionNumber = list.length + 1;
        dataset = {
          datasetId: existing.datasetId,
          ownerId: existing.ownerId,
          createdAt: existing.createdAt,
          latestVersionId: datasetVersionId,
        };
      } else {
        const datasetId = nextId();
        // datasetId i datasetVersionId muszą być rozłączne w przestrzeni ID
        if (
          datasetId === datasetVersionId ||
          datasets.has(datasetId) ||
          versionsById.has(datasetId)
        ) {
          return { ok: false, code: "ID_COLLISION" };
        }
        versionNumber = 1;
        dataset = {
          datasetId,
          ownerId: input.ownerId,
          createdAt,
          latestVersionId: datasetVersionId,
        };
      }

      const version: CatalogVersion = {
        datasetVersionId,
        datasetId: dataset.datasetId,
        version: versionNumber,
        name: input.name,
        description: input.description,
        declaredOrigin: input.declaredOrigin,
        processingDescription: input.processingDescription,
        ownerId: dataset.ownerId,
        stewardId: input.stewardId,
        visibility: input.visibility,
        personalDataStatus: input.personalDataStatus,
        createdAt,
        inspectionId: input.inspectionId,
        filename: input.filename,
        headers: [...input.headers],
        rowCount: input.rowCount,
        columnCount: input.columnCount,
        quality: {
          completeness: copyMetric(input.quality.completeness),
          uniqueness: copyMetric(input.quality.uniqueness),
        },
        contacts: input.contacts.map(copyContact),
        aiStatus: "NOT_REQUESTED",
      };

      // Atomowy zapis synchroniczny po wszystkich await w serwisie.
      datasets.set(dataset.datasetId, dataset);
      const list = versionsByDataset.get(dataset.datasetId) ?? [];
      list.push(version);
      versionsByDataset.set(dataset.datasetId, list);
      versionsById.set(datasetVersionId, version);

      return {
        ok: true,
        dataset: copyDataset(dataset),
        version: copyVersion(version),
      };
    },
  };
}
