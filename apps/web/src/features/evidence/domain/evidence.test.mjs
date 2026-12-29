import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRisk } from "../../risk/evaluate-risk.ts";
import { assessEvidence, evidenceCodes } from "./index.ts";
const input = { datasetVersionId: "v1", intendedUse: "analiza demo" };
const answers = {
  PROHIBITED_SIGNAL: "NO",
  HIGH_RISK_CONTEXT: "NO",
  SAFETY_COMPONENT: "NO",
  MATERIAL_IMPACT: "NO",
  ...Object.fromEntries(evidenceCodes.map((k) => [k, "YES"])),
};
for (const [level, override] of [
  ["POTENTIAL_PROHIBITED", { PROHIBITED_SIGNAL: "YES" }],
  ["HIGH_RISK_CANDIDATE", { HIGH_RISK_CONTEXT: "YES" }],
  ["UNDETERMINED", { MATERIAL_IMPACT: "UNKNOWN" }],
  ["LOW_SCREENING_RISK", {}],
]) {
  for (const declaration of ["YES", "NO", "UNDETERMINED"]) {
    test(level + " / " + declaration, () => {
      const screening = evaluateRisk({ ...answers, ...override }, declaration);
      assert.equal(screening.level, level);
      const result = assessEvidence({
        ...input,
        screening,
        notes: { REPRESENTATIVENESS: " ", LEGAL_BASIS: "Uzasadnienie demo" },
      });
      assert.equal(result.humanReviewRequired, true);
      assert.equal(result.escalation, level === "POTENTIAL_PROHIBITED");
      assert.equal(result.points.length, 6);
      for (const code of ["REPRESENTATIVENESS", "BIAS_REVIEW"]) {
        assert.equal(result.blockers.includes(code), level !== "LOW_SCREENING_RISK");
        assert.equal(result.points.find((p) => p.code === code).status, "MISSING");
      }
      const basis = result.points.find((p) => p.code === "LEGAL_BASIS");
      assert.equal(basis.reason, "Uzasadnienie demo");
      assert.equal(basis.status, declaration === "NO" ? "NOT_APPLICABLE" : "DOCUMENTED");
    });
  }
}
test("opis nie zastępuje negatywnej odpowiedzi", () => {
  const screening = evaluateRisk({ ...answers, DOCUMENTATION: "NO" }, "YES");
  const notes = Object.fromEntries(evidenceCodes.map((k) => [k, "Dokument demo"]));
  const result = assessEvidence({ ...input, screening, notes });
  assert.deepEqual(result.blockers, ["DOCUMENTATION"]);
  assert.equal(result.points.find((p) => p.code === "DOCUMENTATION").status, "GAP");
});
