/**
 * HTTP odbiór risk (integracja S3 — CATALOG, bez DEMO).
 * Wymaga DATAGUARD_HTTP_BASE i żywego serwera Next.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ALL_QUESTION_IDS } from "../questions.ts";

const BASE = (process.env.DATAGUARD_HTTP_BASE || "").replace(/\/$/, "");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../..");
const fixturePath = path.join(root, "tests/fixtures/sprint3.csv");

function answers(over = {}) {
  const a = {};
  for (const id of ALL_QUESTION_IDS) a[id] = "NO";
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
  Object.assign(a, over);
  return a;
}

async function up() {
  if (!BASE) return false;
  try {
    const res = await fetch(`${BASE}/risk`, { signal: AbortSignal.timeout(2000) });
    return res.status > 0;
  } catch {
    return false;
  }
}

const ready = await up();
const httpTest = ready
  ? test
  : (name, fn) => test(name, { skip: "Ustaw DATAGUARD_HTTP_BASE i uruchom serwer" }, fn);

async function post(body) {
  const res = await fetch(`${BASE}/api/risk/assessments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return { res, body: await res.json() };
}

async function get(p) {
  const res = await fetch(`${BASE}${p}`, { cache: "no-store" });
  return { res, body: await res.json() };
}

async function registerCatalog() {
  const csv = readFileSync(fixturePath);
  const form = new FormData();
  form.set("name", `Risk HTTP ${Date.now()}`);
  form.set("declaredOrigin", "http-risk");
  form.set("processingDescription", "test");
  form.set("ownerId", "U-02");
  form.set("stewardId", "U-03");
  form.set("visibility", "CATALOG");
  form.set("personalDataStatus", "UNDETERMINED");
  form.set("file", new File([csv], "sprint3.csv", { type: "text/csv" }));
  const res = await fetch(`${BASE}/api/catalog/datasets`, {
    method: "POST",
    body: form,
    cache: "no-store",
  });
  const body = await res.json();
  assert.equal(res.status, 201, JSON.stringify(body));
  return body.version;
}

httpTest("subjects CATALOG + A/B levels + historia", async () => {
  const before = await get("/api/risk/subjects");
  assert.equal(before.res.status, 200);
  assert.ok(Array.isArray(before.body.subjects));
  assert.ok(before.body.subjects.every((s) => s.source === "CATALOG"));

  const version = await registerCatalog();
  const sub = await get("/api/risk/subjects");
  assert.ok(sub.body.subjects.some((s) => s.datasetVersionId === version.datasetVersionId));
  assert.ok(sub.body.subjects.every((s) => s.source === "CATALOG"));

  const a = await post({
    datasetVersionId: version.datasetVersionId,
    intendedUse: "Prognoza obciążenia",
    assessedBy: "U-02",
    answers: answers({ LEGAL_BASIS: "UNKNOWN", MINIMISATION: "UNKNOWN" }),
  });
  assert.equal(a.res.status, 201, JSON.stringify(a.body));
  assert.equal(a.body.assessment.result.level, "LOW_SCREENING_RISK");
  assert.equal(a.body.assessment.result.requiresDpoReview, true); // UNDETERMINED
  assert.equal(a.body.assessment.subject.source, "CATALOG");

  const b = await post({
    datasetVersionId: version.datasetVersionId,
    intendedUse: "Ranking kandydatów",
    assessedBy: "U-02",
    answers: answers({ HIGH_RISK_CONTEXT: "YES", BIAS_REVIEW: "NO" }),
  });
  assert.equal(b.res.status, 201);
  assert.equal(b.body.assessment.result.level, "HIGH_RISK_CANDIDATE");
  assert.notEqual(b.body.assessment.assessmentId, a.body.assessment.assessmentId);

  const hist = await get(
    `/api/risk/assessments?datasetVersionId=${encodeURIComponent(version.datasetVersionId)}`,
  );
  assert.ok(hist.body.assessments.length >= 2);

  const aAgain = await get(
    `/api/risk/assessments/${encodeURIComponent(a.body.assessment.assessmentId)}`,
  );
  assert.equal(aAgain.body.assessment.intendedUse, "Prognoza obciążenia");

  const c = await post({
    datasetVersionId: version.datasetVersionId,
    intendedUse: "Triage zgłoszeń",
    assessedBy: "U-03",
    answers: answers({
      PROHIBITED_SIGNAL: "YES",
      HIGH_RISK_CONTEXT: "YES",
      SAFETY_COMPONENT: "UNKNOWN",
      MATERIAL_IMPACT: "NO",
      LEGAL_BASIS: "UNKNOWN",
      MINIMISATION: "NO",
    }),
  });
  assert.equal(c.body.assessment.result.level, "POTENTIAL_PROHIBITED");
  assert.equal(c.body.assessment.result.requiresDpoReview, true);
});

httpTest("F — walidacja 400/413/404", async () => {
  const version = await registerCatalog();

  const bad = await post({
    datasetVersionId: "not-uuid",
    intendedUse: "x",
    assessedBy: "y",
    answers: answers(),
  });
  assert.equal(bad.res.status, 400);

  const missing = await post({
    datasetVersionId: "33333333-3333-4333-8333-333333333333",
    intendedUse: "cel",
    assessedBy: "u",
    answers: answers(),
  });
  assert.equal(missing.res.status, 404);

  const huge = "x".repeat(17 * 1024);
  const res = await fetch(`${BASE}/api/risk/assessments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      datasetVersionId: version.datasetVersionId,
      intendedUse: huge,
      assessedBy: "u",
      answers: answers(),
    }),
  });
  assert.equal(res.status, 413);

  const nf = await get("/api/risk/assessments/00000000-0000-4000-8000-000000000000");
  assert.equal(nf.res.status, 404);
});
