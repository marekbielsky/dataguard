/**
 * E2E HTTP — pełna ścieżka Sprint 3 (bez Playwright).
 * Wymaga: DATAGUARD_HTTP_BASE=http://127.0.0.1:3160
 *
 * katalog (CATALOG) → raport inspekcji → risk assessment → wniosek DRAFT → SUBMITTED
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = (process.env.DATAGUARD_HTTP_BASE || '').replace(/\/$/, '');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixturePath = path.join(root, 'tests/fixtures/sprint3.csv');

async function serverUp() {
  if (!BASE) return false;
  try {
    const res = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(2500) });
    return res.status > 0;
  } catch {
    return false;
  }
}

const up = await serverUp();
const e2e = up
  ? test
  : (name, fn) =>
      test(name, { skip: 'Brak DATAGUARD_HTTP_BASE lub serwer nie odpowiada' }, fn);

function answers(over = {}) {
  const base = {
    PROHIBITED_SIGNAL: 'NO',
    HIGH_RISK_CONTEXT: 'NO',
    SAFETY_COMPONENT: 'NO',
    MATERIAL_IMPACT: 'NO',
    REPRESENTATIVENESS: 'YES',
    BIAS_REVIEW: 'YES',
    DOCUMENTATION: 'YES',
    HUMAN_OVERSIGHT: 'YES',
    LEGAL_BASIS: 'UNKNOWN',
    MINIMISATION: 'UNKNOWN',
  };
  return { ...base, ...over };
}

async function get(p) {
  const res = await fetch(`${BASE}${p}`, { cache: 'no-store' });
  return { res, body: await res.json() };
}

async function postJson(p, body) {
  const res = await fetch(`${BASE}${p}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return { res, body: await res.json() };
}

async function patchJson(p, body) {
  const res = await fetch(`${BASE}${p}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return { res, body: await res.json() };
}

e2e('E2E S3: katalog → inspekcja → risk → wniosek SUBMITTED', async () => {
  const csv = readFileSync(fixturePath);
  const form = new FormData();
  form.set('name', 'Fixture Sprint3');
  form.set('declaredOrigin', 'tests/fixtures/sprint3.csv');
  form.set('processingDescription', 'E2E integracja');
  form.set('ownerId', 'U-02');
  form.set('stewardId', 'U-03');
  form.set('visibility', 'CATALOG');
  form.set('personalDataStatus', 'UNDETERMINED');
  form.set('file', new File([csv], 'sprint3.csv', { type: 'text/csv' }));

  const reg = await fetch(`${BASE}/api/catalog/datasets`, {
    method: 'POST',
    body: form,
    cache: 'no-store',
  });
  const regBody = await reg.json();
  assert.equal(reg.status, 201, JSON.stringify(regBody));
  assert.equal(regBody.ok, true);
  assert.equal(regBody.version.visibility, 'CATALOG');
  assert.ok(regBody.version.inspectionId);
  assert.ok(regBody.version.datasetVersionId);
  assert.ok(Array.isArray(regBody.version.contacts));

  const inspectionId = regBody.version.inspectionId;
  const datasetVersionId = regBody.version.datasetVersionId;

  const insp = await get(`/api/inspections/${encodeURIComponent(inspectionId)}`);
  assert.equal(insp.res.status, 200);
  assert.equal(insp.body.ok, true);
  assert.equal(insp.body.inspection.report.rowCount, 12);
  assert.ok(insp.body.inspection.report.analysis);
  assert.ok(insp.body.inspection.report.analysis.profiles?.length > 0);
  assert.ok(insp.body.inspection.report.analysis.contacts?.length > 0);
  assert.ok(Array.isArray(insp.body.inspection.report.analysis.iqr));
  assert.ok(Array.isArray(insp.body.inspection.report.analysis.similarity));
  // brak surowych komórek
  const dump = JSON.stringify(insp.body);
  assert.ok(!dump.includes('atlas1@example.org'));
  assert.ok(!dump.includes('+12025550101'));

  const subjects = await get('/api/risk/subjects');
  assert.equal(subjects.res.status, 200);
  assert.ok(
    subjects.body.subjects.some((s) => s.datasetVersionId === datasetVersionId),
  );

  const risk = await postJson('/api/risk/assessments', {
    datasetVersionId,
    intendedUse: 'Prognoza obciążenia E2E',
    assessedBy: 'U-01',
    answers: answers(),
  });
  assert.equal(risk.res.status, 201, JSON.stringify(risk.body));
  assert.equal(risk.body.ok, true);
  assert.equal(risk.body.assessment.subject.source, 'CATALOG');
  assert.equal(risk.body.assessment.subject.datasetVersionId, datasetVersionId);
  assert.equal(risk.body.assessment.result.humanReviewRequired, true);
  const assessmentId = risk.body.assessment.assessmentId;

  const created = await postJson('/api/requests', {
    actorId: 'U-01',
    fields: { datasetVersionId },
  });
  assert.equal(created.res.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.request.status, 'DRAFT');
  const requestId = created.body.request.requestId;

  // intendedUse najpierw bez assessmentId (zmiana celu czyści / blokuje jednoczesne podpięcie)
  const patched = await patchJson(`/api/requests/${encodeURIComponent(requestId)}`, {
    actorId: 'U-01',
    expectedRevision: 1,
    changes: {
      intendedUse: 'Prognoza obciążenia E2E',
      usageScope: 'Zespół demo; agregaty; 30 dni',
      justification: 'Test integracji S3',
      riskNotes: 'Syntetyczne dane; ręczny przegląd',
      inspectionId,
    },
  });
  assert.equal(patched.res.status, 200, JSON.stringify(patched.body));
  assert.equal(patched.body.ok, true);
  assert.equal(patched.body.request.revision, 2);
  assert.equal(patched.body.request.fields.inspectionId, inspectionId);
  assert.equal(patched.body.request.fields.assessmentId, null);

  const linked = await patchJson(`/api/requests/${encodeURIComponent(requestId)}`, {
    actorId: 'U-01',
    expectedRevision: 2,
    changes: { assessmentId },
  });
  assert.equal(linked.res.status, 200, JSON.stringify(linked.body));
  assert.equal(linked.body.ok, true);
  assert.equal(linked.body.request.revision, 3);
  assert.equal(linked.body.request.fields.assessmentId, assessmentId);
  assert.ok(linked.body.request.riskEvidence);
  assert.equal(linked.body.request.riskEvidence.assessmentId, assessmentId);

  const submitted = await postJson(
    `/api/requests/${encodeURIComponent(requestId)}/submit`,
    { actorId: 'U-01', expectedRevision: 3 },
  );
  assert.equal(submitted.res.status, 200, JSON.stringify(submitted.body));
  assert.equal(submitted.body.ok, true);
  assert.equal(submitted.body.request.status, 'SUBMITTED');
  assert.equal(submitted.body.request.revision, 4);
  assert.ok(submitted.body.request.submission);
  assert.equal(submitted.body.request.submission.fields.inspectionId, inspectionId);
  assert.ok(submitted.body.request.submission.expectedReviewRoles.includes('DPO'));
  assert.equal(submitted.body.request.history.length, 4);

  // reload
  const again = await get(`/api/requests/${encodeURIComponent(requestId)}`);
  assert.equal(again.body.request.status, 'SUBMITTED');
  assert.deepEqual(
    again.body.request.submission.fields.intendedUse,
    'Prognoza obciążenia E2E',
  );
});

e2e('E2E S3: puste subjects na świeżej bazie przed rejestracją — lista OK', async () => {
  const list = await get('/api/catalog/datasets');
  assert.equal(list.res.status, 200);
  assert.equal(list.body.ok, true);
  assert.ok(Array.isArray(list.body.datasets));
});
