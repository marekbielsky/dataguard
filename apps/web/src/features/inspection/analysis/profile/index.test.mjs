import test from "node:test";
import assert from "node:assert/strict";
import { profileColumns } from "./index.ts";

const sampleA = () => ({
  headers: ["id", "customer", "email", "amount"],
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

/** Próbka B: trzy zamiany w A. */
const sampleB = () => {
  const data = sampleA();
  data.rows[7][2] = "h@example.org";
  data.rows[8][3] = "18";
  data.rows[1][1] = "Marta Zielona";
  return data;
};

/** Jedna kolumna `x` z podanymi wartościami. */
const column = (values, header = "x") => ({ headers: [header], rows: values.map((v) => [v]) });
const one = (values, header) => profileColumns(column(values, header))[0];

test("Próbka A i granice", () => {
  const data = sampleA();
  const before = structuredClone(data);
  const [name, mail, money] = profileColumns(data);
  assert.equal(name.format, "TEXT");
  assert.deepEqual(mail, {
    column: "email",
    format: "EMAIL",
    matched: 8,
    total: 9,
    exceptions: [9],
  });
  assert.equal(money.format, "NUMBER");
  assert.equal(money.matched, 9);
  assert.equal(
    profileColumns({ headers: ["x"], rows: [["1"], ["2"], ["3"], ["4"]] })[0].format,
    "UNKNOWN",
  );
  assert.deepEqual(data, before);
});

test("Próbka A — pełny wynik, tylko email ma wyjątek", () => {
  assert.deepEqual(profileColumns(sampleA()), [
    { column: "customer", format: "TEXT", matched: 0, total: 9, exceptions: [] },
    { column: "email", format: "EMAIL", matched: 8, total: 9, exceptions: [9] },
    { column: "amount", format: "NUMBER", matched: 9, total: 9, exceptions: [] },
  ]);
});

test("Próbka B — email 9/9 bez wyjątków", () => {
  const [name, mail, money] = profileColumns(sampleB());
  assert.deepEqual(mail, {
    column: "email",
    format: "EMAIL",
    matched: 9,
    total: 9,
    exceptions: [],
  });
  assert.equal(name.format, "TEXT");
  assert.deepEqual(money, {
    column: "amount",
    format: "NUMBER",
    matched: 9,
    total: 9,
    exceptions: [],
  });
});

test("Próg 80%: 4/5 daje format, 3/5 daje TEXT", () => {
  assert.deepEqual(one(["1", "2", "3", "4", "abc"]), {
    column: "x",
    format: "NUMBER",
    matched: 4,
    total: 5,
    exceptions: [6],
  });
  assert.deepEqual(one(["1", "2", "3", "abc", "def"]), {
    column: "x",
    format: "TEXT",
    matched: 0,
    total: 5,
    exceptions: [],
  });
});

test("Mała próba: 4/4 daje UNKNOWN z rzeczywistym total", () => {
  assert.deepEqual(one(["1", "2", "3", "4"]), {
    column: "x",
    format: "UNKNOWN",
    matched: 0,
    total: 4,
    exceptions: [],
  });
});

test("Same spacje i puste komórki nie liczą się do total", () => {
  assert.deepEqual(one(["   ", "", "\t", " ", "  ", ""]), {
    column: "x",
    format: "UNKNOWN",
    matched: 0,
    total: 0,
    exceptions: [],
  });
});

test("Brak wierszy", () => {
  assert.deepEqual(profileColumns({ headers: ["id", "a", "b"], rows: [] }), [
    { column: "a", format: "UNKNOWN", matched: 0, total: 0, exceptions: [] },
    { column: "b", format: "UNKNOWN", matched: 0, total: 0, exceptions: [] },
  ]);
  assert.deepEqual(profileColumns({ headers: [], rows: [] }), []);
});

test("Daty: 2024-02-29 poprawna, 2026-02-29 błędna", () => {
  const r = one([
    "2024-02-29",
    "2026-02-28",
    "2000-02-29",
    "0001-01-01",
    "9999-12-31",
    "2026-02-29",
  ]);
  assert.equal(r.format, "DATE");
  assert.equal(r.matched, 5);
  assert.deepEqual(r.exceptions, [7]);
});

test("Daty: zły format, nieistniejące dni i rok 0000 nie pasują", () => {
  const r = one([
    "2026-01-01",
    "2026-04-31",
    "1900-02-29",
    "0000-01-01",
    "2026-1-01",
    "2026-13-01",
    "2026-01-01T00:00",
  ]);
  assert.equal(r.format, "TEXT");
  assert.equal(r.total, 7);
});

test("Telefon: plus, 9–15 cyfr, spacje ASCII i łączniki usuwane", () => {
  const r = one([
    "+48 600 700 800",
    "+48-600-700-801",
    "+123456789",
    "+123456789012345",
    " +48600700802 ",
    "48600700803",
  ]);
  assert.deepEqual(r, { column: "x", format: "PHONE", matched: 5, total: 6, exceptions: [7] });
  const tooShortOrLong = one([
    "+12345678",
    "+1234567890123456",
    "+48 600 700 800",
    "+48 600 700 801",
    "+48 600 700 802",
  ]);
  assert.equal(tooShortOrLong.format, "TEXT");
});

test("Liczby: ułamki z kropką i minus; przecinek, wykładnik i kropka na brzegu nie pasują", () => {
  const ok = one(["1.5", "-2.25", "0", "-0.5", "10", "1,5"]);
  assert.deepEqual(ok, { column: "x", format: "NUMBER", matched: 5, total: 6, exceptions: [7] });
  const bad = one(["1e3", ".5", "1.", "+1", "1 000"]);
  assert.equal(bad.format, "TEXT");
});

test("Pomijana jest tylko kolumna o nazwie dokładnie id; ID jest profilowane", () => {
  const data = {
    headers: ["id", "ID", "Id ", "name"],
    rows: [
      ["1", "1", "1", "a"],
      ["2", "2", "2", "b"],
      ["3", "3", "3", "c"],
      ["4", "4", "4", "d"],
      ["5", "5", "5", "e"],
    ],
  };
  const result = profileColumns(data);
  assert.deepEqual(
    result.map((p) => p.column),
    ["ID", "Id ", "name"],
  );
  assert.equal(result[0].format, "NUMBER");
  assert.equal(result[0].matched, 5);
});

test("Numer rekordu = indeks wiersza + 2, także gdy wcześniej jest pusta komórka", () => {
  // wiersze: [pusta, a@x.pl, b@x.pl, ' ', c@x.pl, zły, d@x.pl] → zły w indeksie 5 = rekord 7
  const r = one(["", "a@x.pl", "b@x.pl", " ", "c@x.pl", "zly-adres", "d@x.pl"]);
  assert.deepEqual(r, { column: "x", format: "EMAIL", matched: 4, total: 5, exceptions: [7] });
});

test("Wyjątki rosnąco i bez surowych wartości w wyniku", () => {
  const values = ["1", "x", "2", "3", "4", "5", "6", "7", "y", "8"];
  const r = one(values);
  assert.equal(r.format, "NUMBER");
  assert.deepEqual(r.exceptions, [3, 10]);
  const serialized = JSON.stringify(profileColumns(sampleA()));
  for (const raw of ["Anna Kowalska", "a@example.org", "brak_at"]) {
    assert.ok(!serialized.includes(raw), `wynik nie powinien zawierać "${raw}"`);
  }
});

test("Brak dominującego formatu przy mieszance typów daje TEXT", () => {
  const r = one(["1", "2", "3", "2026-01-01", "2026-01-02", "2026-01-03"]);
  assert.equal(r.format, "TEXT");
  assert.equal(r.matched, 0);
});

test("Wejście nie jest mutowane (zamrożone dane)", () => {
  const data = sampleA();
  const frozen = {
    headers: Object.freeze([...data.headers]),
    rows: Object.freeze(data.rows.map((r) => Object.freeze([...r]))),
  };
  const before = structuredClone(data);
  assert.doesNotThrow(() => profileColumns(frozen));
  profileColumns(data);
  assert.deepEqual(data, before);
});
