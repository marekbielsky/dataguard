import type { ResolveRiskSubject, RiskSubject } from "../contract";

/** Stałe syntetyczne wersje DEMO — nie rejestrowane w katalogu. */
export const DEMO_SUBJECTS: readonly RiskSubject[] = [
  {
    datasetId: "11111111-1111-4111-8111-111111111111",
    datasetVersionId: "11111111-1111-4111-8111-111111111112",
    version: 1,
    name: "Telemetria demo",
    inspectionId: "11111111-1111-4111-8111-111111111113",
    personalDataStatus: "NO",
    source: "DEMO",
  },
  {
    datasetId: "22222222-2222-4222-8222-222222222221",
    datasetVersionId: "22222222-2222-4222-8222-222222222222",
    version: 1,
    name: "Zgłoszenia demo",
    inspectionId: "22222222-2222-4222-8222-222222222223",
    personalDataStatus: "UNDETERMINED",
    source: "DEMO",
  },
] as const;

export function listDemoSubjects(): RiskSubject[] {
  return DEMO_SUBJECTS.map((s) => ({ ...s }));
}

export const resolveDemoSubject: ResolveRiskSubject = async (datasetVersionId) => {
  const found = DEMO_SUBJECTS.find((s) => s.datasetVersionId === datasetVersionId);
  return found ? { ...found } : null;
};
