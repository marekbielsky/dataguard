/**
 * Integracyjne testy HTTP PR #14 (scenariusze A–H).
 *
 * Wymaga działającego serwera Next na 127.0.0.1:
 *   DATAGUARD_HTTP_BASE=http://127.0.0.1:3140 pnpm exec node --test ...
 * albo skryptu scripts/run-pr14-http.mjs (build + start + test).
 *
 * Bez serwera suite jest pomijany (skip), żeby `node --test` lokalnie
 * nie padał przy samym typecheck/unit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CSV_A,
  CSV_B,
  CSV_C,
  CSV_D,
  CSV_E,
  CSV_G,
  CSV_H_ONLY_ID,
  CSV_H_ID_UPPER,
  buildCsvF,
  assertCaseA,
  assertCaseB,
  assertCaseC,
  assertCaseD,
  assertCaseE,
  assertCaseF,
  assertCaseHOnlyId,
  assertCaseHUpperId,
} from './pr14-fixtures.mjs';
import { MAX_FILE_BYTES } from '../contract.ts';

const BASE = (process.env.DATAGUARD_HTTP_BASE || '').replace(/\/$/, '');

async function serverUp() {
  if (!BASE) return false;
  try {
    const res = await fetch(`${BASE}/inspection`, {
      method: 'GET',
      signal: AbortSignal.timeout(2000),
    });
    return res.status > 0;
  } catch {
    return false;
  }
}

const up = await serverUp();
const httpTest = up
  ? test
  : (name, fn) =>
      test(name, { skip: 'Brak DATAGUARD_HTTP_BASE lub serwer nie odpowiada na 127.0.0.1' }, fn);

async function postCsv(content, filename = 'sample.csv') {
  const bytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const form = new FormData();
  form.set('file', new File([bytes], filename, { type: 'text/csv' }));
  const res = await fetch(`${BASE}/api/inspections`, {
    method: 'POST',
    body: form,
    cache: 'no-store',
  });
  const body = await res.json();
  return { res, body };
}

async function postRaw(form) {
  const res = await fetch(`${BASE}/api/inspections`, {
    method: 'POST',
    body: form,
    cache: 'no-store',
  });
  const body = await res.json();
  return { res, body };
}

async function getById(id) {
  const res = await fetch(`${BASE}/api/inspections/${encodeURIComponent(id)}`, {
    cache: 'no-store',
  });
  const body = await res.json();
  return { res, body };
}

httpTest('HTTP A — POST 201, profile EMAIL 8/9, GET równy POST', async () => {
  const { res, body } = await postCsv(CSV_A, 'A.csv');
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(body.ok, true);
  assertCaseA(assert, body.inspection);

  const got = await getById(body.inspection.id);
  assert.equal(got.res.status, 200);
  assert.equal(got.body.ok, true);
  assert.deepEqual(got.body.inspection, body.inspection);
});

httpTest('HTTP B — nowy ID; ponowny GET A zachowuje wyjątek rekordu 9', async () => {
  const a = await postCsv(CSV_A, 'A.csv');
  assert.equal(a.body.ok, true);
  const b = await postCsv(CSV_B, 'B.csv');
  assert.equal(b.res.status, 201);
  assertCaseB(assert, b.body.inspection);
  assert.notEqual(a.body.inspection.id, b.body.inspection.id);

  const aAgain = await getById(a.body.inspection.id);
  assert.equal(aAgain.res.status, 200);
  assert.deepEqual(aAgain.body.inspection, a.body.inspection);
  assertCaseA(assert, aAgain.body.inspection);
});

httpTest('HTTP C — PHONE 9/9', async () => {
  const { res, body } = await postCsv(CSV_C, 'C.csv');
  assert.equal(res.status, 201);
  assertCaseC(assert, body.inspection);
});

httpTest('HTTP D — 5/6, 2/3, issues i UNKNOWN', async () => {
  const { res, body } = await postCsv(CSV_D, 'D.csv');
  assert.equal(res.status, 201);
  assertCaseD(assert, body.inspection);
});

httpTest('HTTP E — BOM/CRLF 17/18 EMAIL 4/5', async () => {
  const { res, body } = await postCsv(CSV_E, 'E.csv');
  assert.equal(res.status, 201);
  assertCaseE(assert, body.inspection);
});

httpTest('HTTP F — 1000 wierszy / sześć profili', async () => {
  const { res, body } = await postCsv(buildCsvF(), 'F-check40-iso.csv');
  assert.equal(res.status, 201);
  assertCaseF(assert, body.inspection);
});

httpTest('HTTP G — ROW_WIDTH 422 record 3; błędy wejścia bez zapisu', async () => {
  const marker = await postCsv(CSV_A, 'marker.csv');
  assert.equal(marker.body.ok, true);

  const g = await postCsv(CSV_G, 'G.csv');
  assert.equal(g.res.status, 422);
  assert.deepEqual(g.body, { ok: false, code: 'ROW_WIDTH', record: 3 });

  const still = await getById(marker.body.inspection.id);
  assert.deepEqual(still.body.inspection, marker.body.inspection);

  const noFile = await postRaw(new FormData());
  assert.equal(noFile.res.status, 400);
  assert.deepEqual(noFile.body, { ok: false, code: 'INVALID_INPUT' });

  const huge = new Uint8Array(MAX_FILE_BYTES + 1);
  huge.fill(0x61);
  const tooLarge = await postCsv(huge, 'huge.csv');
  assert.equal(tooLarge.res.status, 413);
  assert.deepEqual(tooLarge.body, { ok: false, code: 'FILE_TOO_LARGE' });

  const badEnc = await postCsv(new Uint8Array([0xff, 0xfe, 0x00]), 'bin.csv');
  assert.equal(badEnc.res.status, 422);
  assert.deepEqual(badEnc.body, { ok: false, code: 'INVALID_ENCODING' });

  const empty = await postCsv('', 'empty.csv');
  assert.equal(empty.res.status, 422);
  assert.deepEqual(empty.body, { ok: false, code: 'EMPTY_FILE' });

  const headerOnly = await postCsv('id,name\n', 'header-only.csv');
  assert.equal(headerOnly.res.status, 422);
  assert.deepEqual(headerOnly.body, { ok: false, code: 'NO_ROWS' });

  const badHeader = await postCsv(',x\n1,a', 'bad-header.csv');
  assert.equal(badHeader.res.status, 422);
  assert.equal(badHeader.body.code, 'INVALID_HEADER');

  const badQuote = await postCsv('id,name\n1,"A', 'bad-quote.csv');
  assert.equal(badQuote.res.status, 422);
  assert.equal(badQuote.body.code, 'BAD_CSV');

  const missing = await getById('nie-istnieje-123');
  assert.equal(missing.res.status, 404);
  assert.deepEqual(missing.body, { ok: false, code: 'NOT_FOUND' });
});

httpTest('HTTP H — profiles [] oraz ID zamiast id', async () => {
  const onlyId = await postCsv(CSV_H_ONLY_ID, 'H-id.csv');
  assert.equal(onlyId.res.status, 201);
  assertCaseHOnlyId(assert, onlyId.body.inspection);

  const upper = await postCsv(CSV_H_ID_UPPER, 'H-ID.csv');
  assert.equal(upper.res.status, 201);
  assertCaseHUpperId(assert, upper.body.inspection);
});
