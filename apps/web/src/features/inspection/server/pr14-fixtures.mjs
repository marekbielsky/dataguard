/**
 * Próbki CSV i asercje odbiorcze PR #14 (scenariusze A–H).
 * Współdzielone przez testy pipeline'u i HTTP.
 */

export const CSV_A = [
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

/** B: poprawiony email, amount i customer względem A. */
export const CSV_B = [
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

export const CSV_C = [
  'id,phone,amount',
  '1,+48000000000,10',
  '2,+48000000000,-11.5',
  '3,+48000000000,12',
  '4,+48000000000,13',
  '5,+48000000000,14',
  '6,+48000000000,15',
  '7,+48000000000,16',
  '8,+48000000000,17',
  '9,+48000000000,18',
].join('\n');

export const CSV_D = ['id,name', '1,A', '1,', '2,B'].join('\n');

/** E: BOM + CRLF, cytowany przecinek i znak nowej linii, pusty e-mail, zły e-mail. */
export const CSV_E =
  '\uFEFFid,email,note\r\n' +
  '1,a@example.org,"hello, world\r\nsecond line"\r\n' +
  '2,   ,ok\r\n' +
  '3,b@example.org,n3\r\n' +
  '4,c@example.org,n4\r\n' +
  '5,not-an-email,n5\r\n' +
  '6,d@example.org,n6\r\n';

export const CSV_G = ['id,name', '1,A', '2'].join('\n');

export const CSV_H_ONLY_ID = ['id', '1', '2', '3'].join('\n');

export const CSV_H_ID_UPPER = [
  'ID,name',
  '1,a',
  '2,b',
  '3,c',
  '4,d',
  '5,e',
].join('\n');

/** Syntetyczny F: 1000 wierszy, 7 kolumn, przecinek, daty ISO (odpowiednik F-check40-iso). */
export function buildCsvF() {
  const header = 'id,obszar,zbior,data,pola,wypelnione,brakujace';
  const rows = [];
  for (let i = 1; i <= 1000; i++) {
    const id = `OBS${String(i).padStart(4, '0')}`;
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String((i % 12) + 1).padStart(2, '0');
    rows.push(
      [
        id,
        i % 2 === 0 ? 'LOGISTYKA' : 'PRODUKCJA',
        `ZB${String((i % 20) + 1).padStart(2, '0')}`,
        `2026-${month}-${day}`,
        String(100 + (i % 50)),
        String(80 + (i % 40)),
        String(i % 30),
      ].join(','),
    );
  }
  return [header, ...rows].join('\n');
}

export function csvFile(content, name = 'sample.csv') {
  if (typeof content === 'string') {
    return new File([content], name, { type: 'text/csv' });
  }
  return new File([content], name, { type: 'application/octet-stream' });
}

export function metric(numerator, denominator) {
  return {
    numerator,
    denominator,
    ratio: denominator === 0 ? null : numerator / denominator,
  };
}

export function assertMetric(assert, actual, numerator, denominator) {
  assert.equal(actual.numerator, numerator);
  assert.equal(actual.denominator, denominator);
  if (denominator === 0) assert.equal(actual.ratio, null);
  else assert.equal(actual.ratio, numerator / denominator);
}

export function assertProfile(assert, actual, expected) {
  assert.deepEqual(actual, expected);
}

/** Wspólne asercje na udanym wyniku inspekcji (pipeline lub HTTP body). */
export function assertCaseA(assert, inspection) {
  assert.equal(inspection.report.rowCount, 9);
  assertMetric(assert, inspection.report.completeness, 36, 36);
  assertMetric(assert, inspection.report.uniqueness, 9, 9);
  assert.deepEqual(inspection.report.issues, []);
  assert.deepEqual(inspection.recommendations, []);
  assert.deepEqual(inspection.report.analysis.profiles, [
    { column: 'customer', format: 'TEXT', matched: 0, total: 9, exceptions: [] },
    { column: 'email', format: 'EMAIL', matched: 8, total: 9, exceptions: [9] },
    { column: 'amount', format: 'NUMBER', matched: 9, total: 9, exceptions: [] },
  ]);
}

export function assertCaseB(assert, inspection) {
  assert.equal(inspection.report.rowCount, 9);
  assertMetric(assert, inspection.report.completeness, 36, 36);
  assertMetric(assert, inspection.report.uniqueness, 9, 9);
  assert.deepEqual(inspection.report.issues, []);
  assert.deepEqual(inspection.report.analysis.profiles, [
    { column: 'customer', format: 'TEXT', matched: 0, total: 9, exceptions: [] },
    { column: 'email', format: 'EMAIL', matched: 9, total: 9, exceptions: [] },
    { column: 'amount', format: 'NUMBER', matched: 9, total: 9, exceptions: [] },
  ]);
}

export function assertCaseC(assert, inspection) {
  assert.equal(inspection.report.rowCount, 9);
  assert.deepEqual(inspection.report.analysis.profiles, [
    { column: 'phone', format: 'PHONE', matched: 9, total: 9, exceptions: [] },
    { column: 'amount', format: 'NUMBER', matched: 9, total: 9, exceptions: [] },
  ]);
}

export function assertCaseD(assert, inspection) {
  assert.equal(inspection.report.rowCount, 3);
  assertMetric(assert, inspection.report.completeness, 5, 6);
  assertMetric(assert, inspection.report.uniqueness, 2, 3);
  assert.deepEqual(inspection.report.issues, [
    { code: 'MISSING_VALUE', column: 'name', records: [3] },
    { code: 'DUPLICATE_KEY', column: 'id', records: [2, 3] },
  ]);
  assert.equal(inspection.recommendations.length, 2);
  assert.equal(inspection.recommendations[0].code, 'MISSING_VALUE');
  assert.equal(inspection.recommendations[1].code, 'DUPLICATE_KEY');
  assert.deepEqual(inspection.report.analysis.profiles, [
    { column: 'name', format: 'UNKNOWN', matched: 0, total: 2, exceptions: [] },
  ]);
}

export function assertCaseE(assert, inspection) {
  assert.equal(inspection.report.rowCount, 6);
  assertMetric(assert, inspection.report.completeness, 17, 18);
  assertMetric(assert, inspection.report.uniqueness, 6, 6);
  assert.deepEqual(inspection.report.issues, [
    { code: 'MISSING_VALUE', column: 'email', records: [3] },
  ]);
  assert.equal(inspection.recommendations.length, 1);
  const email = inspection.report.analysis.profiles.find((p) => p.column === 'email');
  assert.deepEqual(email, {
    column: 'email',
    format: 'EMAIL',
    matched: 4,
    total: 5,
    exceptions: [6],
  });
}

export function assertCaseF(assert, inspection) {
  assert.equal(inspection.report.rowCount, 1000);
  assertMetric(assert, inspection.report.completeness, 7000, 7000);
  assertMetric(assert, inspection.report.uniqueness, 1000, 1000);
  assert.deepEqual(inspection.report.issues, []);
  const profiles = inspection.report.analysis.profiles;
  assert.equal(profiles.length, 6);
  assert.deepEqual(
    profiles.map((p) => [p.column, p.format, p.matched, p.total]),
    [
      ['obszar', 'TEXT', 0, 1000],
      ['zbior', 'TEXT', 0, 1000],
      ['data', 'DATE', 1000, 1000],
      ['pola', 'NUMBER', 1000, 1000],
      ['wypelnione', 'NUMBER', 1000, 1000],
      ['brakujace', 'NUMBER', 1000, 1000],
    ],
  );
}

export function assertCaseHOnlyId(assert, inspection) {
  assert.deepEqual(inspection.report.analysis.profiles, []);
}

export function assertCaseHUpperId(assert, inspection) {
  assert.ok(inspection.report.issues.some((i) => i.code === 'MISSING_KEY_COLUMN'));
  assert.equal(inspection.report.uniqueness.ratio, null);
  assert.deepEqual(inspection.report.analysis.profiles, [
    { column: 'ID', format: 'NUMBER', matched: 5, total: 5, exceptions: [] },
    { column: 'name', format: 'TEXT', matched: 0, total: 5, exceptions: [] },
  ]);
}
