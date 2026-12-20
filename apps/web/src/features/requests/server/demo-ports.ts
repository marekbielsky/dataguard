import type {
  RequestPorts,
  RequestSubject,
  ResolveActor,
} from "../contract.ts";

export const DEMO_SUBJECTS: readonly RequestSubject[] = [
  {
    datasetId: "11111111-1111-4111-8111-111111111111",
    datasetVersionId: "11111111-1111-4111-8111-111111111112",
    version: 1,
    name: "Telemetria demo",
    inspectionId: "11111111-1111-4111-8111-111111111113",
    personalDataStatus: "NO",
    visibility: "CATALOG",
    ownerId: "U-02",
    stewardId: "U-03",
    source: "DEMO",
  },
  {
    datasetId: "11111111-1111-4111-8111-111111111111",
    datasetVersionId: "11111111-1111-4111-8111-111111111114",
    version: 2,
    name: "Telemetria demo",
    inspectionId: null,
    personalDataStatus: "NO",
    visibility: "CATALOG",
    ownerId: "U-02",
    stewardId: "U-03",
    source: "DEMO",
  },
  {
    datasetId: "22222222-2222-4222-8222-222222222221",
    datasetVersionId: "22222222-2222-4222-8222-222222222222",
    version: 1,
    name: "Zgłoszenia demo",
    inspectionId: "22222222-2222-4222-8222-222222222223",
    personalDataStatus: "UNDETERMINED",
    visibility: "CATALOG",
    ownerId: "U-02",
    stewardId: "U-03",
    source: "DEMO",
  },
  {
    datasetId: "33333333-3333-4333-8333-333333333331",
    datasetVersionId: "33333333-3333-4333-8333-333333333332",
    version: 1,
    name: "Zbiór ograniczony demo",
    inspectionId: null,
    personalDataStatus: "YES",
    visibility: "RESTRICTED",
    ownerId: "U-02",
    stewardId: "U-03",
    source: "DEMO",
  },
] as const;

const KNOWN_INSPECTIONS = new Set([
  "11111111-1111-4111-8111-111111111113",
  "22222222-2222-4222-8222-222222222223",
]);

const DEMO_ACTORS = new Set(["U-01", "U-02"]);

export const resolveDemoActor: ResolveActor = async (actorId) => {
  const id = actorId.trim();
  if (!DEMO_ACTORS.has(id)) return null;
  return { actorId: id };
};

export function createDemoPorts(): RequestPorts {
  return {
    async resolveSubject(datasetVersionId) {
      const found = DEMO_SUBJECTS.find((s) => s.datasetVersionId === datasetVersionId);
      return found ? { ...found } : null;
    },
    async listSubjects() {
      return DEMO_SUBJECTS.filter((s) => s.visibility === "CATALOG").map((s) => ({ ...s }));
    },
    async hasInspection(inspectionId) {
      return KNOWN_INSPECTIONS.has(inspectionId);
    },
    async resolveRisk() {
      return null;
    },
  };
}
