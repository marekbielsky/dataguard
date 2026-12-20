import test from 'node:test';
import assert from 'node:assert/strict';
import { createInspectionStore } from './create-inspection-store.ts';

const metric = (numerator, denominator) => ({
  numerator,
  denominator,
  ratio: denominator === 0 ? null : numerator / denominator,
});

function draftWithAnalysis() {
  return {
    filename: 'a.csv',
    report: {
      rowCount: 9,
      completeness: metric(36, 36),
      uniqueness: metric(9, 9),
      issues: [],
      analysis: {
        profiles: [
          {
            column: 'customer',
            format: 'TEXT',
            matched: 0,
            total: 9,
            exceptions: [],
          },
          {
            column: 'email',
            format: 'EMAIL',
            matched: 8,
            total: 9,
            exceptions: [9],
          },
        ],
      },
      // Pole spoza kontraktu — nie może trafić do magazynu.
      rawRows: [['secret']],
      leaked: true,
    },
    recommendations: [],
    extraTop: 'drop-me',
  };
}

function draftWithoutAnalysis() {
  return {
    filename: 'legacy.csv',
    report: {
      rowCount: 3,
      completeness: metric(5, 6),
      uniqueness: metric(2, 3),
      issues: [{ code: 'MISSING_VALUE', column: 'name', records: [3] }],
    },
    recommendations: [
      {
        code: 'MISSING_VALUE',
        column: 'name',
        records: [3],
        action: 'Sprawdź brakujące wartości w źródle.',
      },
    ],
  };
}

function storeWithId(id = 'insp-1') {
  let n = 0;
  return createInspectionStore({
    nextId: () => (n++ === 0 ? id : `${id}-${n}`),
    now: () => '2026-12-20T12:00:00.000Z',
  });
}

test('save i get zwracają głęboko równy inspection z analysis.profiles', () => {
  const store = storeWithId('a-1');
  const saved = store.save(draftWithAnalysis());
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  const got = store.get('a-1');
  assert.ok(got);
  assert.deepEqual(got, saved.inspection);
  assert.deepEqual(got.report.analysis, {
    profiles: [
      { column: 'customer', format: 'TEXT', matched: 0, total: 9, exceptions: [] },
      { column: 'email', format: 'EMAIL', matched: 8, total: 9, exceptions: [9] },
    ],
  });
});

test('mutacja draftu, wyniku save i pierwszego get nie psuje kolejnego get', () => {
  const store = storeWithId('iso-1');
  const draft = draftWithAnalysis();
  const saved = store.save(draft);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  const firstGet = store.get('iso-1');
  assert.ok(firstGet);

  // Mutacje wejścia po save.
  draft.filename = 'mutated.csv';
  draft.report.rowCount = 0;
  draft.report.analysis.profiles[1].exceptions.push(99);
  draft.report.analysis.profiles.push({
    column: 'hack',
    format: 'TEXT',
    matched: 0,
    total: 1,
    exceptions: [],
  });
  draft.report.analysis.profiles[0].column = 'changed';

  // Mutacje wyniku save.
  saved.inspection.filename = 'save-mut';
  saved.inspection.report.analysis.profiles[1].exceptions[0] = 1;
  saved.inspection.report.analysis.profiles[1].matched = 0;
  saved.inspection.report.analysis.profiles.pop();

  // Mutacje pierwszego get.
  firstGet.filename = 'get-mut';
  firstGet.report.analysis.profiles[1].exceptions.reverse();
  firstGet.report.analysis.profiles[1].exceptions.push(42);
  firstGet.report.completeness.numerator = -1;
  firstGet.report.analysis.profiles = [];

  const secondGet = store.get('iso-1');
  assert.ok(secondGet);
  assert.deepEqual(secondGet, {
    id: 'iso-1',
    createdAt: '2026-12-20T12:00:00.000Z',
    filename: 'a.csv',
    report: {
      rowCount: 9,
      completeness: metric(36, 36),
      uniqueness: metric(9, 9),
      issues: [],
      analysis: {
        profiles: [
          {
            column: 'customer',
            format: 'TEXT',
            matched: 0,
            total: 9,
            exceptions: [],
          },
          {
            column: 'email',
            format: 'EMAIL',
            matched: 8,
            total: 9,
            exceptions: [9],
          },
        ],
      },
    },
    recommendations: [],
  });
});

test('stary raport bez analysis nie dostaje pustego analysis', () => {
  const store = storeWithId('legacy-1');
  const saved = store.save(draftWithoutAnalysis());
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  assert.equal('analysis' in saved.inspection.report, false);
  const got = store.get('legacy-1');
  assert.ok(got);
  assert.equal('analysis' in got.report, false);
  assert.equal(got.report.analysis, undefined);
});

test('odrzuca pola spoza kontraktu na każdym poziomie', () => {
  const store = storeWithId('strip-1');
  const draft = draftWithAnalysis();
  draft.report.analysis.profiles[0].rawValue = 'a@example.org';
  draft.report.analysis.profiles[0].extra = true;
  draft.report.analysis.secret = 'nope';
  draft.report.issues.push?.({ code: 'MISSING_VALUE', column: 'x', records: [2] });
  // issues było puste — dodajemy issue z dodatkowym polem
  draft.report.issues = [
    { code: 'MISSING_VALUE', column: 'x', records: [2], peek: 'cell' },
  ];
  draft.recommendations = [
    {
      code: 'MISSING_VALUE',
      column: 'x',
      records: [2],
      action: 'Napraw',
      internal: true,
    },
  ];

  const saved = store.save(draft);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  const json = JSON.stringify(saved.inspection);
  assert.ok(!json.includes('rawRows'));
  assert.ok(!json.includes('leaked'));
  assert.ok(!json.includes('drop-me'));
  assert.ok(!json.includes('a@example.org'));
  assert.ok(!json.includes('rawValue'));
  assert.ok(!json.includes('secret'));
  assert.ok(!json.includes('peek'));
  assert.ok(!json.includes('internal'));
  assert.ok(!json.includes('"extra"'));

  assert.deepEqual(Object.keys(saved.inspection).sort(), [
    'createdAt',
    'filename',
    'id',
    'recommendations',
    'report',
  ]);
  assert.deepEqual(Object.keys(saved.inspection.report).sort(), [
    'analysis',
    'completeness',
    'issues',
    'rowCount',
    'uniqueness',
  ]);
  assert.deepEqual(Object.keys(saved.inspection.report.analysis).sort(), [
    'profiles',
  ]);
  assert.deepEqual(
    Object.keys(saved.inspection.report.analysis.profiles[0]).sort(),
    ['column', 'exceptions', 'format', 'matched', 'total'],
  );
  assert.deepEqual(Object.keys(saved.inspection.report.issues[0]).sort(), [
    'code',
    'column',
    'records',
  ]);
  assert.deepEqual(Object.keys(saved.inspection.recommendations[0]).sort(), [
    'action',
    'code',
    'column',
    'records',
  ]);
});

test('ID_COLLISION przy powtórzonym nextId', () => {
  const store = createInspectionStore({
    nextId: () => 'same',
    now: () => '2026-12-20T12:00:00.000Z',
  });
  const first = store.save(draftWithoutAnalysis());
  assert.equal(first.ok, true);
  const second = store.save(draftWithoutAnalysis());
  assert.deepEqual(second, { ok: false, code: 'ID_COLLISION' });
});

test('profiles: [] jest zachowywane (wyłącznie kolumna id)', () => {
  const store = storeWithId('only-id');
  const draft = {
    filename: 'id-only.csv',
    report: {
      rowCount: 2,
      completeness: metric(2, 2),
      uniqueness: metric(2, 2),
      issues: [],
      analysis: { profiles: [] },
    },
    recommendations: [],
  };
  const saved = store.save(draft);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.deepEqual(saved.inspection.report.analysis, { profiles: [] });
  assert.deepEqual(store.get('only-id')?.report.analysis, { profiles: [] });
});
