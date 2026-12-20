import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRisk } from "./evaluate-risk.ts";
const ALL_QUESTION_IDS = [
  "PROHIBITED_SIGNAL",
  "HIGH_RISK_CONTEXT",
  "SAFETY_COMPONENT",
  "MATERIAL_IMPACT",
  "REPRESENTATIVENESS",
  "BIAS_REVIEW",
  "DOCUMENTATION",
  "HUMAN_OVERSIGHT",
  "LEGAL_BASIS",
  "MINIMISATION",
];

function answers(over = {}) {
  const a = {};
  for (const id of ALL_QUESTION_IDS) a[id] = "NO";
  // default readiness YES for many scenarios
  for (const id of [
    "REPRESENTATIVENESS",
    "BIAS_REVIEW",
    "DOCUMENTATION",
    "HUMAN_OVERSIGHT",
    "LEGAL_BASIS",
    "MINIMISATION",
  ]) {
    a[id] = "YES";
  }
  return { ...a, ...over };
}

test("A — cztery NO + gotowość: LOW_SCREENING, N/A RODO przy PDO NO", () => {
  const r = evaluateRisk(answers({ LEGAL_BASIS: "UNKNOWN", MINIMISATION: "UNKNOWN" }), "NO");
  assert.equal(r.level, "LOW_SCREENING_RISK");
  assert.deepEqual(r.reasonCodes, ["NO_SIGNALS_DECLARED"]);
  assert.equal(r.readiness, "MANUAL_REVIEW_REQUIRED");
  assert.equal(r.requiresDpoReview, false);
  assert.equal(r.humanReviewRequired, true);
  const lb = r.findings.find((f) => f.questionId === "LEGAL_BASIS");
  const mn = r.findings.find((f) => f.questionId === "MINIMISATION");
  assert.equal(lb.status, "NOT_APPLICABLE");
  assert.equal(mn.status, "NOT_APPLICABLE");
  assert.equal(r.findings.length, 6);
});

test("B — HIGH_RISK_CONTEXT YES + BIAS NO → HIGH_RISK + GAPS", () => {
  const r = evaluateRisk(answers({ HIGH_RISK_CONTEXT: "YES", BIAS_REVIEW: "NO" }), "NO");
  assert.equal(r.level, "HIGH_RISK_CANDIDATE");
  assert.ok(r.reasonCodes.includes("SIGNAL_HIGH_RISK_CONTEXT"));
  assert.equal(r.readiness, "GAPS_IDENTIFIED");
  assert.equal(r.findings.find((f) => f.questionId === "BIAS_REVIEW").status, "GAP");
});

test("C — PROHIBITED YES ma pierwszeństwo; DPO przy UNDETERMINED", () => {
  const r = evaluateRisk(
    answers({
      PROHIBITED_SIGNAL: "YES",
      HIGH_RISK_CONTEXT: "YES",
      SAFETY_COMPONENT: "UNKNOWN",
      MATERIAL_IMPACT: "NO",
      LEGAL_BASIS: "UNKNOWN",
      MINIMISATION: "NO",
    }),
    "UNDETERMINED",
  );
  assert.equal(r.level, "POTENTIAL_PROHIBITED");
  assert.deepEqual(r.reasonCodes, [
    "SIGNAL_PROHIBITED_SIGNAL",
    "SIGNAL_HIGH_RISK_CONTEXT",
    "UNKNOWN_SAFETY_COMPONENT",
  ]);
  assert.equal(r.readiness, "GAPS_IDENTIFIED");
  assert.equal(r.requiresDpoReview, true);
});

test("D — wszystkie sygnały UNKNOWN → UNDETERMINED", () => {
  const r = evaluateRisk(
    answers({
      PROHIBITED_SIGNAL: "UNKNOWN",
      HIGH_RISK_CONTEXT: "UNKNOWN",
      SAFETY_COMPONENT: "UNKNOWN",
      MATERIAL_IMPACT: "UNKNOWN",
    }),
    "YES",
  );
  assert.equal(r.level, "UNDETERMINED");
  assert.equal(r.reasonCodes.length, 4);
  assert.ok(r.reasonCodes.every((c) => c.startsWith("UNKNOWN_")));
  assert.equal(r.requiresDpoReview, true);
});

test("E — YES przy PROHIBITED UNKNOWN zachowuje UNKNOWN w kodach", () => {
  const r = evaluateRisk(
    answers({
      PROHIBITED_SIGNAL: "UNKNOWN",
      HIGH_RISK_CONTEXT: "YES",
    }),
    "NO",
  );
  assert.equal(r.level, "HIGH_RISK_CANDIDATE");
  assert.ok(r.reasonCodes.includes("UNKNOWN_PROHIBITED_SIGNAL"));
  assert.ok(r.reasonCodes.includes("SIGNAL_HIGH_RISK_CONTEXT"));
});

test("nie mutuje answers", () => {
  const a = answers({ HIGH_RISK_CONTEXT: "YES" });
  const frozen = Object.freeze({ ...a });
  evaluateRisk(frozen, "NO");
  assert.equal(frozen.HIGH_RISK_CONTEXT, "YES");
});
