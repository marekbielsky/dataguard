/**
 * HTTP odbiór PR #13. Wymaga DATAGUARD_HTTP_BASE=http://127.0.0.1:3151
 * Nie startuje serwera — uruchom osobno, potem ten plik.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_SUBJECTS } from './demo-subjects.ts';
import { ALL_QUESTION_IDS } from '../questions.ts';

const BASE = (process.env.DATAGUARD_HTTP_BASE || '').replace(/\/$/, '');
const tele = DEMO_SUBJECTS[0];
const zglo = DEMO_SUBJECTS[1];

function answers(over = {}) {
  const a = {};
  for (const id of ALL_QUESTION_IDS) a[id] = 'NO';
  for (const id of [
    'REPRESENTATIVENESS',
    'BIAS_REVIEW',
    'DOCUMENTATION',
    'HUMAN_OVERSIGHT',
    'LEGAL_BASIS',
    'MINIMISATION',
  ]) {
    a[id] = 'YES';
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
  : (name, fn) =>
      test(name, { skip: 'Ustaw DATAGUARD_HTTP_BASE i uruchom serwer (np. :3151)' }, fn);

async function post(body) {
  const res = await fetch(`${BASE}/api/risk/assessments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return { res, body: await res.json() };
}

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { cache: 'no-store' });
  return { res, body: await res.json() };
}

httpTest('subjects DEMO + A/B telemetria + C zgłoszenia', async () => {
  const sub = await get('/api/risk/subjects');
  assert.equal(sub.res.status, 200);
  assert.equal(sub.body.subjects.length, 2);
  assert.ok(sub.body.subjects.every((s) => s.source === 'DEMO'));

  const a = await post({
    datasetVersionId: tele.datasetVersionId,
    intendedUse: 'Prognoza obciążenia',
    assessedBy: 'U-02',
    answers: answers({ LEGAL_BASIS: 'UNKNOWN', MINIMISATION: 'UNKNOWN' }),
  });
  assert.equal(a.res.status, 201);
  assert.equal(a.body.assessment.result.level, 'LOW_SCREENING_RISK');
  assert.equal(a.body.assessment.result.requiresDpoReview, false);

  const b = await post({
    datasetVersionId: tele.datasetVersionId,
    intendedUse: 'Ranking kandydatów',
    assessedBy: 'U-02',
    answers: answers({ HIGH_RISK_CONTEXT: 'YES', BIAS_REVIEW: 'NO' }),
  });
  assert.equal(b.res.status, 201);
  assert.equal(b.body.assessment.result.level, 'HIGH_RISK_CANDIDATE');
  assert.notEqual(b.body.assessment.assessmentId, a.body.assessment.assessmentId);

  const hist = await get(
    `/api/risk/assessments?datasetVersionId=${encodeURIComponent(tele.datasetVersionId)}`,
  );
  assert.ok(hist.body.assessments.length >= 2);

  const aAgain = await get(
    `/api/risk/assessments/${encodeURIComponent(a.body.assessment.assessmentId)}`,
  );
  assert.equal(aAgain.body.assessment.intendedUse, 'Prognoza obciążenia');

  const c = await post({
    datasetVersionId: zglo.datasetVersionId,
    intendedUse: 'Triage zgłoszeń',
    assessedBy: 'U-03',
    answers: answers({
      PROHIBITED_SIGNAL: 'YES',
      HIGH_RISK_CONTEXT: 'YES',
      SAFETY_COMPONENT: 'UNKNOWN',
      MATERIAL_IMPACT: 'NO',
      LEGAL_BASIS: 'UNKNOWN',
      MINIMISATION: 'NO',
    }),
  });
  assert.equal(c.body.assessment.result.level, 'POTENTIAL_PROHIBITED');
  assert.equal(c.body.assessment.result.requiresDpoReview, true);
});

httpTest('F — walidacja 400/413/404', async () => {
  const bad = await post({
    datasetVersionId: 'not-uuid',
    intendedUse: 'x',
    assessedBy: 'y',
    answers: answers(),
  });
  assert.equal(bad.res.status, 400);

  const missing = await post({
    datasetVersionId: '33333333-3333-4333-8333-333333333333',
    intendedUse: 'cel',
    assessedBy: 'u',
    answers: answers(),
  });
  assert.equal(missing.res.status, 404);

  const huge = 'x'.repeat(17 * 1024);
  const res = await fetch(`${BASE}/api/risk/assessments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      datasetVersionId: tele.datasetVersionId,
      intendedUse: huge,
      assessedBy: 'u',
      answers: answers(),
    }),
  });
  assert.equal(res.status, 413);

  const nf = await get('/api/risk/assessments/00000000-0000-4000-8000-000000000000');
  assert.equal(nf.res.status, 404);
});
