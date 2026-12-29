import test from "node:test";
import assert from "node:assert/strict";
import { createAssessment } from "./server/create-assessment.ts";
import { createRiskStore } from "./storage/create-risk-store.ts";
import { evidenceCodes } from "../evidence/domain/index.ts";
const input = {
  datasetVersionId: "de9fa184-5707-41e2-90cf-4e49ce725a72",
  intendedUse: "analiza",
  assessedBy: "tester",
  answers: {
    PROHIBITED_SIGNAL: "NO",
    HIGH_RISK_CONTEXT: "YES",
    SAFETY_COMPONENT: "NO",
    MATERIAL_IMPACT: "NO",
    ...Object.fromEntries(evidenceCodes.map((k) => [k, "YES"])),
  },
};
function fixture() {
  return {
    store: createRiskStore({ now: () => "2026-03-31", nextId: () => "r1" }),
    hasInspection: () => true,
    resolveSubject: async (datasetVersionId) => ({
      datasetVersionId,
      inspectionId: "i",
      personalDataStatus: "YES",
    }),
  };
}
test("bez opisów S3 nadal działa i sygnalizuje brak populacji", async () => {
  const { assessment } = await createAssessment(input, fixture());
  assert.ok(assessment.evidence.blockers.includes("REPRESENTATIVENESS"));
  assert.equal(assessment.evidence.datasetVersionId, input.datasetVersionId);
  assert.equal(assessment.evidence.intendedUse, input.intendedUse);
});
test("nie przyjmuj wyniku klienta ani opisów ponad limit", async () => {
  for (const delta of [
    { evidence: {} },
    { result: {} },
    { notes: { BIAS_REVIEW: "x".repeat(501) } },
    { notes: { extra: "opis" } },
  ]) {
    assert.equal((await createAssessment({ ...input, ...delta }, fixture())).code, "INVALID_INPUT");
  }
});
test("odczyt odtwarza niezależny wynik", async () => {
  const deps = fixture();
  const { assessment } = await createAssessment(
    { ...input, notes: { REPRESENTATIVENESS: "Populacja demo" } },
    deps,
  );
  const copy = deps.store.get("r1");
  assert.deepEqual(copy.evidence, assessment.evidence);
  copy.evidence.points.length = 0;
  assert.equal(deps.store.get("r1").evidence.points.length, 6);
});
