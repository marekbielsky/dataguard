import test from "node:test";
import assert from "node:assert/strict";
import { createRiskStore } from "./create-risk-store.ts";
import { evaluateRisk } from "../evaluate-risk.ts";
import { validateCreateInput } from "../validation.ts";

const ALL = [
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

function fullAnswers(over = {}) {
  const a = {};
  for (const id of ALL) a[id] = "NO";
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

const tele = {
  datasetId: "11111111-1111-4111-8111-111111111111",
  datasetVersionId: "11111111-1111-4111-8111-111111111112",
  version: 1,
  name: "Telemetria demo",
  inspectionId: "11111111-1111-4111-8111-111111111113",
  personalDataStatus: "NO",
  source: "DEMO",
};

function storeFactory() {
  let n = 0;
  return createRiskStore({
    nextId: () => `a-${++n}`,
    now: () => `2026-12-20T16:00:${String(n).padStart(2, "0")}.000Z`,
  });
}

test("magazyn: głęboka kopia i historia od najnowszej", () => {
  const store = storeFactory();
  const result = evaluateRisk(fullAnswers(), tele.personalDataStatus);
  const s1 = store.save({
    questionnaireVersion: "1.0",
    subject: tele,
    intendedUse: "A",
    assessedBy: "U1",
    answers: fullAnswers(),
    result,
  });
  const s2 = store.save({
    questionnaireVersion: "1.0",
    subject: tele,
    intendedUse: "B",
    assessedBy: "U1",
    answers: fullAnswers({ HIGH_RISK_CONTEXT: "YES", BIAS_REVIEW: "NO" }),
    result: evaluateRisk(
      fullAnswers({ HIGH_RISK_CONTEXT: "YES", BIAS_REVIEW: "NO" }),
      tele.personalDataStatus,
    ),
  });
  assert.equal(s1.ok && s2.ok, true);
  s1.assessment.result.reasonCodes.push("HACK");
  s1.assessment.answers.PROHIBITED_SIGNAL = "YES";
  const got = store.get(s1.assessment.assessmentId);
  assert.deepEqual(got.result.reasonCodes, ["NO_SIGNALS_DECLARED"]);
  assert.equal(got.answers.PROHIBITED_SIGNAL, "NO");
  const list = store.list(tele.datasetVersionId);
  assert.equal(list.length, 2);
  assert.equal(list[0].intendedUse, "B");
});

test("CAPACITY nie kasuje historii", () => {
  let n = 0;
  const store = createRiskStore({
    nextId: () => `x-${++n}`,
    now: () => "2026-12-20T00:00:00.000Z",
    maxAssessments: 1,
  });
  const result = evaluateRisk(fullAnswers(), "NO");
  assert.equal(
    store.save({
      questionnaireVersion: "1.0",
      subject: tele,
      intendedUse: "one",
      assessedBy: "u",
      answers: fullAnswers(),
      result,
    }).ok,
    true,
  );
  assert.deepEqual(
    store.save({
      questionnaireVersion: "1.0",
      subject: tele,
      intendedUse: "two",
      assessedBy: "u",
      answers: fullAnswers(),
      result,
    }),
    { ok: false, code: "CAPACITY" },
  );
  assert.equal(store.list().length, 1);
});

test("walidacja odrzuca extra field i brak answers", () => {
  const bad = validateCreateInput({
    datasetVersionId: tele.datasetVersionId,
    intendedUse: "x",
    assessedBy: "y",
    answers: fullAnswers(),
    result: { level: "x" },
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.field, "result");
  const incomplete = { ...fullAnswers() };
  delete incomplete.BIAS_REVIEW;
  const miss = validateCreateInput({
    datasetVersionId: tele.datasetVersionId,
    intendedUse: "cel",
    assessedBy: "u",
    answers: incomplete,
  });
  assert.equal(miss.ok, false);
  assert.equal(miss.field, "answers.BIAS_REVIEW");
});

test("serwis (składany): CATALOG subject + mismatch + 404", async () => {
  const store = storeFactory();
  async function createAssessment(raw, resolveSubject) {
    const input = validateCreateInput(raw);
    if (input.ok === false) return input;
    const subject = await resolveSubject(input.datasetVersionId);
    if (!subject) return { ok: false, code: "NOT_FOUND", field: "datasetVersionId" };
    if (subject.datasetVersionId !== input.datasetVersionId) {
      return { ok: false, code: "SUBJECT_MISMATCH" };
    }
    const result = evaluateRisk(input.answers, subject.personalDataStatus);
    const saved = store.save({
      questionnaireVersion: "1.0",
      subject,
      intendedUse: input.intendedUse,
      assessedBy: input.assessedBy,
      answers: input.answers,
      result,
    });
    if (!saved.ok) return { ok: false, code: saved.code };
    return { ok: true, assessment: saved.assessment };
  }

  const catalogSubject = { ...tele, source: "CATALOG", name: "Wersja katalogowa test" };
  const ok = await createAssessment(
    {
      datasetVersionId: tele.datasetVersionId,
      intendedUse: "Test adaptera CATALOG",
      assessedBy: "U-T",
      answers: fullAnswers(),
    },
    async (id) => (id === tele.datasetVersionId ? { ...catalogSubject } : null),
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.assessment.subject.source, "CATALOG");

  const mismatch = await createAssessment(
    {
      datasetVersionId: tele.datasetVersionId,
      intendedUse: "bad",
      assessedBy: "U-T",
      answers: fullAnswers(),
    },
    async () => ({ ...catalogSubject, datasetVersionId: "99999999-9999-4999-8999-999999999999" }),
  );
  assert.equal(mismatch.code, "SUBJECT_MISMATCH");

  const missing = await createAssessment(
    {
      datasetVersionId: "33333333-3333-4333-8333-333333333333",
      intendedUse: "brak",
      assessedBy: "U-T",
      answers: fullAnswers(),
    },
    async () => null,
  );
  assert.equal(missing.code, "NOT_FOUND");
});

test("F07 — brak raportu inspekcji → NOT_FOUND inspectionId", async () => {
  const { createAssessment } = await import("../server/create-assessment.ts");
  const store = storeFactory();
  const res = await createAssessment(
    {
      datasetVersionId: tele.datasetVersionId,
      intendedUse: "cel",
      assessedBy: "U-01",
      answers: fullAnswers(),
    },
    {
      store,
      resolveSubject: async () => ({ ...tele, source: "CATALOG" }),
      hasInspection: () => false,
    },
  );
  assert.equal(res.ok, false);
  assert.equal(res.code, "NOT_FOUND");
  assert.equal(res.field, "inspectionId");
});

test("F07 — raport istnieje → OK", async () => {
  const { createAssessment } = await import("../server/create-assessment.ts");
  const store = storeFactory();
  const res = await createAssessment(
    {
      datasetVersionId: tele.datasetVersionId,
      intendedUse: "cel",
      assessedBy: "U-01",
      answers: fullAnswers(),
    },
    {
      store,
      resolveSubject: async () => ({ ...tele, source: "CATALOG" }),
      hasInspection: (id) => id === tele.inspectionId,
    },
  );
  assert.equal(res.ok, true);
});
