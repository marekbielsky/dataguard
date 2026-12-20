import test from "node:test";
import assert from "node:assert/strict";
import { classifyContacts } from "./index.ts";

const HEADERS = ["id", "customer", "email", "amount"];

const sampleA = () => ({
  headers: [...HEADERS],
  rows: [
    ["1", "Anna Kowalska", "a@example.org", "10"],
    ["2", "Anna Kowalski", "b@example.org", "11"],
    ["3", "Piotr Nowak", "c@example.org", "12"],
    ["4", "Robert Lis", "d@example.org", "13"],
    ["5", "Julia Mazur", "e@example.org", "14"],
    ["6", "Tomasz Krawiec", "f@example.org", "15"],
    ["7", "Ewa Baran", "g@example.org", "16"],
    ["8", "Oskar Polak", "brak_at", "17"],
    ["9", "Iga Wilk", "i@example.org", "100"],
  ],
});

/** Próbka B: trzy zamiany w próbce A. */
const sampleB = () => {
  const data = sampleA();
  data.rows[7][2] = "h@example.org";
  data.rows[8][3] = "18";
  data.rows[1][1] = "Marta Zielona";
  return data;
};

/** Zbiór z jedną kolumną. */
const single = (header, values) => ({ headers: [header], rows: values.map((value) => [value]) });
const classifyOne = (header, values) => classifyContacts(single(header, values))[0];

const emails = (count) => Array.from({ length: count }, (_, i) => `user${i}@example.org`);
const phones = (count) => Array.from({ length: count }, (_, i) => `+4800000000${i}`);

const unknown = (column, total) => ({
  column,
  label: "UNKNOWN",
  matched: 0,
  total,
  headerMatch: false,
  score: 0,
});
const closeTo = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

test("Próbka A i granice", () => {
  const data = sampleA();
  const before = structuredClone(data);
  const [name, mail, money] = classifyContacts(data);
  assert.equal(name.label, "UNKNOWN");
  assert.equal(money.label, "UNKNOWN");
  assert.equal(mail.label, "EMAIL");
  assert.equal(mail.headerMatch, true);
  assert.equal(mail.matched, 8);
  assert.equal(mail.total, 9);
  assert.ok(Math.abs(mail.score - 41 / 45) < 1e-12);
  assert.equal(
    classifyContacts({ headers: ["email"], rows: Array(5).fill(["tekst"]) })[0].label,
    "UNKNOWN",
  );
  assert.deepEqual(data, before);
});

test("Próbka A: kolejność kolumn bez id i pełny wynik UNKNOWN", () => {
  const result = classifyContacts(sampleA());
  assert.deepEqual(
    result.map((c) => c.column),
    ["customer", "email", "amount"],
  );
  assert.deepEqual(result[0], unknown("customer", 9));
  assert.deepEqual(result[2], unknown("amount", 9));
});

test("Próbka B: email 9/9, ocena 1", () => {
  const [name, mail, money] = classifyContacts(sampleB());
  assert.deepEqual(mail, {
    column: "email",
    label: "EMAIL",
    matched: 9,
    total: 9,
    headerMatch: true,
    score: 1,
  });
  assert.equal(name.label, "UNKNOWN");
  assert.equal(money.label, "UNKNOWN");
});

test("Sama nazwa kolumny nie wystarcza", () => {
  assert.deepEqual(
    classifyOne("email", ["jeden", "dwa", "trzy", "cztery", "pięć"]),
    unknown("email", 5),
  );
  assert.deepEqual(
    classifyOne("telefon", ["jeden", "dwa", "trzy", "cztery", "pięć"]),
    unknown("telefon", 5),
  );
});

test("Obcy nagłówek z 5/5 adresów daje EMAIL 0,8", () => {
  const result = classifyOne("kontakt", emails(5));
  assert.equal(result.label, "EMAIL");
  assert.equal(result.matched, 5);
  assert.equal(result.headerMatch, false);
  closeTo(result.score, 0.8);
});

test("telefon z 4/5 numerów daje PHONE 0,84", () => {
  const result = classifyOne("telefon", [...phones(4), "brak"]);
  assert.equal(result.label, "PHONE");
  assert.equal(result.matched, 4);
  assert.equal(result.total, 5);
  assert.equal(result.headerMatch, true);
  closeTo(result.score, 0.84);
});

test("Próba 4/4 jest za mała, także gdy reszta komórek jest pusta", () => {
  assert.deepEqual(classifyOne("email", emails(4)), unknown("email", 4));
  assert.deepEqual(classifyOne("email", [...emails(4), "", "   "]), unknown("email", 4));
});

test("Pusta kolumna, same spacje i brak wierszy", () => {
  assert.deepEqual(classifyOne("email", ["", "", "", "", ""]), unknown("email", 0));
  assert.deepEqual(classifyOne("phone", ["  ", "\t", " ", "   ", " "]), unknown("phone", 0));
  assert.deepEqual(classifyContacts({ headers: ["id", "email"], rows: [] }), [unknown("email", 0)]);
});

test("Próg: 15/16 przy obcym nagłówku to dokładnie 0,75, a 14/15 to za mało", () => {
  const onThreshold = classifyOne("kontakt", [...emails(15), "brak"]);
  assert.equal(onThreshold.label, "EMAIL");
  assert.equal(onThreshold.matched, 15);
  closeTo(onThreshold.score, 0.75);
  assert.deepEqual(classifyOne("kontakt", [...emails(14), "brak"]), unknown("kontakt", 15));
});

test("Próg z pasującym nagłówkiem: 11/16 to 0,75, a 10/16 to za mało", () => {
  const other = (count) => Array(count).fill("brak");
  const onThreshold = classifyOne("mail", [...emails(11), ...other(5)]);
  assert.equal(onThreshold.label, "EMAIL");
  closeTo(onThreshold.score, 0.75);
  assert.equal(classifyOne("mail", [...emails(10), ...other(6)]).label, "UNKNOWN");
});

test("Remis EMAIL i PHONE daje UNKNOWN", () => {
  assert.deepEqual(classifyOne("kontakt", [...emails(3), ...phones(3)]), unknown("kontakt", 6));
});

test("O etykiecie decydują wartości, nie nagłówek", () => {
  const result = classifyOne("email", phones(5));
  assert.equal(result.label, "PHONE");
  assert.equal(result.headerMatch, false);
  closeTo(result.score, 0.8);
});

test("Aliasy: trim i wielkość liter tak, dopasowanie częściowe nie", () => {
  for (const header of ["email", "e-mail", "mail", " E-Mail ", "EMAIL"]) {
    const result = classifyOne(header, emails(5));
    assert.equal(result.headerMatch, true, header);
    assert.equal(result.score, 1, header);
    assert.equal(result.column, header);
  }
  for (const header of ["phone", "tel", "telefon", " Telefon "]) {
    assert.equal(classifyOne(header, phones(5)).headerMatch, true, header);
  }
  for (const header of ["email2", "adres email", "e_mail", "gmail"]) {
    assert.equal(classifyOne(header, emails(5)).headerMatch, false, header);
  }
});

test("Telefon: spacje i łączniki dozwolone, wymagany plus i 9–15 cyfr", () => {
  const ok = [
    "+48 000 000 000",
    "+48-000-000-000",
    " +48000000000 ",
    "+123456789",
    "+123456789012345",
  ];
  assert.equal(classifyOne("x", ok).matched, 5);
  const bad = [
    "48000000000",
    "+12345678",
    "+1234567890123456",
    "+48(00)0000000",
    "+48.000.000.000",
  ];
  assert.equal(classifyOne("x", bad).label, "UNKNOWN");
});

test("E-mail: spacje na brzegach pomijane, błędne adresy odrzucane", () => {
  assert.equal(
    classifyOne(
      "x",
      emails(5).map((e) => `  ${e} `),
    ).matched,
    5,
  );
  const bad = ["a@example", "a@@example.org", "a b@example.org", "@example.org", "a@example..org"];
  assert.equal(classifyOne("email", bad).label, "UNKNOWN");
});

test('Pomijane jest tylko dokładne id; ID i " id " zostają', () => {
  const data = { headers: ["ID", "id", " id "], rows: Array(5).fill(["1", "2", "3"]) };
  assert.deepEqual(
    classifyContacts(data).map((c) => c.column),
    ["ID", " id "],
  );
});

test("Wynik nie zawiera surowych danych i ma tylko pola kontraktu", () => {
  const data = {
    headers: ["email", "telefon"],
    rows: emails(5).map((email, i) => [email, phones(5)[i]]),
  };
  const result = classifyContacts(data);
  assert.deepEqual(
    result.map((c) => c.label),
    ["EMAIL", "PHONE"],
  );
  const json = JSON.stringify(result);
  for (const value of data.rows.flat()) assert.ok(!json.includes(value));
  for (const contact of result) {
    assert.deepEqual(Object.keys(contact).sort(), [
      "column",
      "headerMatch",
      "label",
      "matched",
      "score",
      "total",
    ]);
  }
});

test("Nie mutuje wejścia, także zamrożonego", () => {
  const data = sampleB();
  const before = structuredClone(data);
  data.rows.forEach(Object.freeze);
  Object.freeze(data.rows);
  Object.freeze(data.headers);
  Object.freeze(data);
  classifyContacts(data);
  assert.deepEqual(data, before);
});
