/**
 * HTTP odbiór katalogu PR #15.
 * Wymaga: DATAGUARD_HTTP_BASE=http://127.0.0.1:3150
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILE_BYTES } from '../../inspection/contract.ts';

const BASE = (process.env.DATAGUARD_HTTP_BASE || '').replace(/\/$/, '');

const CSV_A = [
  'id,customer,email,amount',
  '1,Anna Kowalska,a@example.org,10',
  '2,Anna Kowalski,b@example.org,11',
  '3,Piotr Nowak,c@example.org,12',
  '4,Robert Lis,d@example.org,13',
  '5,Julia Mazur,e@example.org,14',
  '6,Tomasz Krawiec,f@example.org,15',
  '7,Ewa Baran,g@example.org,16',
  '8,Oskar Polak,brak_at,17',
  '9,Iga Wilk,i@example.org,100',
].join('\n');

const CSV_B = [
  'id,customer,email,amount',
  '1,Anna Kowalska,a@example.org,10',
  '2,Marta Zielona,b@example.org,11',
  '3,Piotr Nowak,c@example.org,12',
  '4,Robert Lis,d@example.org,13',
  '5,Julia Mazur,e@example.org,14',
  '6,Tomasz Krawiec,f@example.org,15',
  '7,Ewa Baran,g@example.org,16',
  '8,Oskar Polak,h@example.org,17',
  '9,Iga Wilk,i@example.org,18',
].join('\n');

const CSV_C = [
  'id,telefon',
  '1,+48000000000',
  '2,+48000000000',
  '3,+48000000000',
  '4,+48000000000',
  '5,+48000000000',
].join('\n');

const CSV_BAD = ['id,name', '1,A', '2'].join('\n');

async function serverUp() {
  if (!BASE) return false;
  try {
    const res = await fetch(`${BASE}/catalog`, { signal: AbortSignal.timeout(2000) });
    return res.status > 0;
  } catch {
    return false;
  }
}

const up = await serverUp();
const httpTest = up
  ? test
  : (name, fn) =>
      test(name, { skip: 'Brak DATAGUARD_HTTP_BASE lub serwer katalogu' }, fn);

function formWith(meta, content, filename = 'sample.csv') {
  const form = new FormData();
  for (const [k, v] of Object.entries(meta)) {
    if (v !== undefined && v !== null) form.set(k, String(v));
  }
  const bytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : content;
  form.set('file', new File([bytes], filename, { type: 'text/csv' }));
  return form;
}

async function post(form) {
  const res = await fetch(`${BASE}/api/catalog/datasets`, {
    method: 'POST',
    body: form,
    cache: 'no-store',
  });
  return { res, body: await res.json() };
}

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { cache: 'no-store' });
  return { res, body: await res.json() };
}

httpTest('A — pusta lista, rejestracja A, kontakty EMAIL 8/9 score 41/45', async () => {
  // Uwaga: lista może nie być pusta jeśli serwer współdzielony — sprawdzamy rejestrację.
  const { res, body } = await post(
    formWith(
      {
        name: 'Zamówienia demo',
        ownerId: 'U-02',
        stewardId: 'U-03',
        declaredOrigin: 'Syntetyczny eksport',
        processingDescription: 'Próbka wygenerowana',
      },
      CSV_A,
      'A.csv',
    ),
  );
  assert.equal(res.status, 201);
  assert.equal(body.ok, true);
  assert.equal(body.version.version, 1);
  assert.equal(body.version.visibility, 'RESTRICTED');
  assert.equal(body.version.personalDataStatus, 'UNDETERMINED');
  assert.equal(body.version.aiStatus, 'NOT_REQUESTED');
  assert.equal(body.version.rowCount, 9);
  assert.equal(body.version.columnCount, 4);
  assert.equal(body.version.quality.completeness.numerator, 36);
  assert.equal(body.version.quality.uniqueness.numerator, 9);
  const email = body.version.contacts.find((c) => c.column === 'email');
  assert.ok(email);
  assert.equal(email.label, 'EMAIL');
  assert.equal(email.matched, 8);
  assert.equal(email.total, 9);
  assert.equal(email.headerMatch, true);
  assert.ok(Math.abs(email.score - 41 / 45) < 1e-12);
  assert.ok(!JSON.stringify(body).includes('a@example.org'));
  assert.ok(!JSON.stringify(body).includes('Anna Kowalska'));

  const insp = await get(`/api/inspections/${encodeURIComponent(body.version.inspectionId)}`);
  assert.equal(insp.res.status, 200);
  assert.equal(insp.body.ok, true);

  // B
  const b = await post(
    formWith(
      {
        datasetId: body.dataset.datasetId,
        name: 'Zamówienia demo B',
        ownerId: 'U-02',
        stewardId: 'U-03',
        declaredOrigin: 'Inne źródło B',
        processingDescription: 'Próbka B',
      },
      CSV_B,
      'B.csv',
    ),
  );
  assert.equal(b.res.status, 201);
  assert.equal(b.body.version.version, 2);
  assert.notEqual(b.body.version.datasetVersionId, body.version.datasetVersionId);
  const emailB = b.body.version.contacts.find((c) => c.column === 'email');
  assert.equal(emailB.matched, 9);
  assert.ok(Math.abs(emailB.score - 1) < 1e-12);

  const aSnap = await get(
    `/api/catalog/versions/${encodeURIComponent(body.version.datasetVersionId)}`,
  );
  assert.equal(aSnap.res.status, 200);
  assert.equal(aSnap.body.version.declaredOrigin, 'Syntetyczny eksport');
  assert.equal(aSnap.body.version.contacts.find((c) => c.column === 'email').matched, 8);

  const ownerChange = await post(
    formWith(
      {
        datasetId: body.dataset.datasetId,
        name: 'Hack',
        ownerId: 'U-99',
        stewardId: 'U-03',
        declaredOrigin: 'x',
      },
      CSV_B,
      'hack.csv',
    ),
  );
  assert.equal(ownerChange.res.status, 400);
  assert.equal(ownerChange.body.code, 'INVALID_INPUT');
  assert.equal(ownerChange.body.field, 'ownerId');

  // C
  const c = await post(
    formWith(
      {
        name: 'Telefony demo',
        ownerId: 'U-02',
        stewardId: 'U-03',
        declaredOrigin: 'Syntetyczny',
      },
      CSV_C,
      'C.csv',
    ),
  );
  assert.equal(c.res.status, 201);
  assert.notEqual(c.body.dataset.datasetId, body.dataset.datasetId);
  assert.equal(c.body.version.version, 1);
  assert.equal(c.body.version.personalDataStatus, 'UNDETERMINED');
  const phone = c.body.version.contacts.find((x) => x.column === 'telefon');
  assert.equal(phone.label, 'PHONE');
  assert.equal(phone.matched, 5);
  assert.ok(Math.abs(phone.score - 1) < 1e-12);
});

httpTest('D/E — 404, walidacja, błędy pliku bez nowej wersji', async () => {
  const missing = await get('/api/catalog/datasets/nie-ma');
  assert.equal(missing.res.status, 404);

  const missingVer = await get('/api/catalog/versions/nie-ma');
  assert.equal(missingVer.res.status, 404);

  const unknownDs = await post(
    formWith(
      {
        datasetId: 'nie-ma-zbioru',
        name: 'X',
        stewardId: 'U-03',
        declaredOrigin: 'y',
      },
      CSV_A,
    ),
  );
  assert.equal(unknownDs.res.status, 404);

  const noName = await post(
    formWith({ ownerId: 'U-02', stewardId: 'U-03', declaredOrigin: 'y' }, CSV_A),
  );
  assert.equal(noName.res.status, 400);
  assert.equal(noName.body.field, 'name');

  const seed = await post(
    formWith(
      {
        name: 'Seed',
        ownerId: 'U-02',
        stewardId: 'U-03',
        declaredOrigin: 'z',
      },
      CSV_A,
    ),
  );
  assert.equal(seed.body.ok, true);
  const before = await get(
    `/api/catalog/datasets/${encodeURIComponent(seed.body.dataset.datasetId)}`,
  );
  const n = before.body.versions.length;

  const rowWidth = await post(
    formWith(
      {
        datasetId: seed.body.dataset.datasetId,
        name: 'Bad',
        stewardId: 'U-03',
        declaredOrigin: 'z',
      },
      CSV_BAD,
    ),
  );
  assert.equal(rowWidth.res.status, 422);
  assert.equal(rowWidth.body.code, 'ROW_WIDTH');
  assert.equal(rowWidth.body.record, 3);

  const huge = new Uint8Array(MAX_FILE_BYTES + 1);
  huge.fill(0x61);
  const tooBig = await post(
    formWith(
      {
        datasetId: seed.body.dataset.datasetId,
        name: 'Big',
        stewardId: 'U-03',
        declaredOrigin: 'z',
      },
      huge,
    ),
  );
  assert.equal(tooBig.res.status, 413);

  const after = await get(
    `/api/catalog/datasets/${encodeURIComponent(seed.body.dataset.datasetId)}`,
  );
  assert.equal(after.body.versions.length, n);
  assert.equal(after.body.dataset.latestVersionId, before.body.dataset.latestVersionId);
});

httpTest('GET list zwraca ok i Cache-Control no-store', async () => {
  const { res, body } = await get('/api/catalog/datasets');
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.ok(Array.isArray(body.datasets));
  assert.equal(res.headers.get('cache-control'), 'no-store');
});
