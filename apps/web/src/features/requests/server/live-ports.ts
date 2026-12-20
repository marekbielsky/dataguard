import type {
  RequestPorts,
  RequestRiskEvidence,
  RequestSubject,
  ResolveActor,
} from "../contract";
import { getCatalogStore } from "@/features/catalog/server/catalog-store";
import { getInspectionStore } from "@/features/inspection/server/inspection-store";
import { getRiskStore } from "@/features/risk/server/risk-store";

const DEMO_ACTORS = new Set(["U-01", "U-02"]);

export const resolveDemoActor: ResolveActor = async (actorId) => {
  const id = actorId.trim();
  if (!DEMO_ACTORS.has(id)) return null;
  return { actorId: id };
};

export function createLivePorts(): RequestPorts {
  return {
    async resolveSubject(datasetVersionId) {
      const v = getCatalogStore().getVersion(datasetVersionId);
      if (!v) return null;
      const subject: RequestSubject = {
        datasetId: v.datasetId,
        datasetVersionId: v.datasetVersionId,
        version: v.version,
        name: v.name,
        ownerId: v.ownerId,
        stewardId: v.stewardId,
        visibility: v.visibility,
        personalDataStatus: v.personalDataStatus,
        inspectionId: v.inspectionId,
        source: "CATALOG",
      };
      return subject;
    },
    async listSubjects() {
      const store = getCatalogStore();
      const out: RequestSubject[] = [];
      for (const { dataset } of store.list()) {
        const detail = store.getDataset(dataset.datasetId);
        if (!detail) continue;
        for (const v of detail.versions) {
          if (v.visibility !== "CATALOG") continue;
          out.push({
            datasetId: v.datasetId,
            datasetVersionId: v.datasetVersionId,
            version: v.version,
            name: v.name,
            ownerId: v.ownerId,
            stewardId: v.stewardId,
            visibility: v.visibility,
            personalDataStatus: v.personalDataStatus,
            inspectionId: v.inspectionId,
            source: "CATALOG",
          });
        }
      }
      return out;
    },
    async hasInspection(inspectionId) {
      return getInspectionStore().get(inspectionId) !== null;
    },
    async resolveRisk(assessmentId) {
      const a = getRiskStore().get(assessmentId);
      if (!a) return null;
      const evidence: RequestRiskEvidence = {
        assessmentId: a.assessmentId,
        datasetId: a.subject.datasetId,
        datasetVersionId: a.subject.datasetVersionId,
        inspectionId: a.subject.inspectionId,
        intendedUse: a.intendedUse,
        personalDataStatus: a.subject.personalDataStatus,
        source: a.subject.source === "CATALOG" ? "CATALOG" : "DEMO",
        level: a.result.level,
        readiness: a.result.readiness,
        humanReviewRequired: true,
      };
      return evidence;
    },
  };
}
