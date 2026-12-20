import type { ResolveRiskSubject, RiskSubject } from "../contract.ts";
import { getCatalogStore } from "../../catalog/server/catalog-store.ts";

export function listCatalogRiskSubjects(): RiskSubject[] {
  const store = getCatalogStore();
  const out: RiskSubject[] = [];
  for (const { dataset } of store.list()) {
    // list all versions for each dataset
    const detail = store.getDataset(dataset.datasetId);
    if (!detail) continue;
    for (const v of detail.versions) {
      out.push({
        datasetId: v.datasetId,
        datasetVersionId: v.datasetVersionId,
        version: v.version,
        name: v.name,
        inspectionId: v.inspectionId,
        personalDataStatus: v.personalDataStatus,
        source: "CATALOG",
      });
    }
  }
  // stable order: newest updated first already from store; keep deterministic by name+version
  out.sort((a, b) => a.name.localeCompare(b.name) || b.version - a.version);
  return out;
}

export const resolveCatalogRiskSubject: ResolveRiskSubject = async (datasetVersionId) => {
  const version = getCatalogStore().getVersion(datasetVersionId);
  if (!version) return null;
  return {
    datasetId: version.datasetId,
    datasetVersionId: version.datasetVersionId,
    version: version.version,
    name: version.name,
    inspectionId: version.inspectionId,
    personalDataStatus: version.personalDataStatus,
    source: "CATALOG",
  };
};
