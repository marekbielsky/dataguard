import test from "node:test";
import assert from "node:assert/strict";
import { findSimilar } from "./index.ts";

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

const sampleB = () => {
  const data = sampleA();
  data.rows[7][2] = "h@example.org";
  data.rows[8][3] = "18";
  data.rows[1][1] = "Marta Zielona";
  return data;
};

/** Zbiór z kolumnami id i name; rekord n = indeks + 2. */
const names = (values) => ({
  headers: ["id", "name"],
  rows: values.map((value, i) => [String(i + 1), value]),
});

const deepFreeze = (data) => {
  data.rows.forEach((row) => Object.freeze(row));
  Object.freeze(data.rows);
  Object.freeze(data.headers);
  return Object.freeze(data);
};

const tuple = (p) => [p.left, p.right];

test("Próbka A i granice", () => {
  const data = sampleA();
  const before = structuredClone(data);
  const r = findSimilar(data, "customer");
  assert.equal(r.comparisons, 1);
  assert.equal(r.truncated, false);
  assert.equal(r.pairs.length, 1);
  const [p] = r.pairs;
  assert.deepEqual([p.left, p.right, p.distance], [2, 3, 1]);
  assert.ok(Math.abs(p.similarity - 12 / 13) < 1e-12);
  assert.throws(() => findSimilar(data, "id"), { name: "RangeError", message: "INVALID_COLUMN" });
  assert.deepEqual(data, before);
});

test("Próbka A: dokładny kształt wyniku bez wartości tekstowych", () => {
  const r = findSimilar(sampleA(), "customer");
  assert.deepEqual(Object.keys(r).sort(), [
    "column",
    "comparisons",
    "pairs",
    "skippedLong",
    "truncated",
  ]);
  assert.equal(r.column, "customer");
  assert.equal(r.skippedLong, 0);
  assert.deepEqual(Object.keys(r.pairs[0]).sort(), ["distance", "left", "right", "similarity"]);
  assert.ok(!JSON.stringify(r).includes("Anna"));
});

test("Próbka B: brak par", () => {
  const r = findSimilar(sampleB(), "customer");
  assert.deepEqual(r.pairs, []);
  assert.equal(r.comparisons, 0);
  assert.equal(r.truncated, false);
});

test("Nieznana kolumna, id i puste dane", () => {
  assert.throws(() => findSimilar(sampleA(), "nie ma"), {
    name: "RangeError",
    message: "INVALID_COLUMN",
  });
  assert.throws(() => findSimilar({ headers: [], rows: [] }, "name"), {
    name: "RangeError",
    message: "INVALID_COLUMN",
  });
  assert.throws(() => findSimilar(names([]), "id"), {
    name: "RangeError",
    message: "INVALID_COLUMN",
  });
  assert.deepEqual(findSimilar(names([]), "name"), {
    column: "name",
    comparisons: 0,
    truncated: false,
    skippedLong: 0,
    pairs: [],
  });
});

test("Normalizacja: NFC, wielkość liter (pl-PL), białe znaki", () => {
  const composed = "Zażółć gęślą";
  const decomposed = composed.normalize("NFD");
  assert.notEqual(composed, decomposed);
  const nfc = findSimilar(names([composed, decomposed]), "name");
  assert.deepEqual(
    nfc.pairs.map((p) => [p.left, p.right, p.distance, p.similarity]),
    [[2, 3, 0, 1]],
  );

  const pl = findSimilar(names(["ŁÓDŹ ŁÓDŹ", "łódź łódź"]), "name");
  assert.deepEqual(
    pl.pairs.map((p) => [p.distance, p.similarity]),
    [[0, 1]],
  );

  const ws = findSimilar(names(["  Anna \t  Kowalska ", "anna kowalska\n"]), "name");
  assert.deepEqual(
    ws.pairs.map((p) => [p.distance, p.similarity]),
    [[0, 1]],
  );

  // Po przycięciu 'abcd' ma 4 znaki, więc jest pomijane.
  assert.equal(findSimilar(names(["  abcd ", "abcd"]), "name").comparisons, 0);
});

test("Próg 9/10", () => {
  // długość 10: odległość 1 przechodzi (0,9), odległość 2 nie
  const r = findSimilar(names(["abcdefghij", "abcdefghiX", "abcdefghXY"]), "name");
  assert.equal(r.comparisons, 3);
  assert.deepEqual(
    r.pairs.map((p) => [...tuple(p), p.distance, p.similarity]),
    [[2, 3, 1, 0.9]],
  );
  // długość 9 i odległość 1: 10 > 9, odpada
  const short = findSimilar(names(["abcdefghi", "abcdefghX"]), "name");
  assert.equal(short.comparisons, 1);
  assert.deepEqual(short.pairs, []);
  // długość 20: odległość 2 przechodzi (2/20), 3 nie; para (3,4) ma odległość 1
  const base = "q".repeat(20);
  const long = findSimilar(names([base, "q".repeat(18) + "zz", "q".repeat(17) + "zzz"]), "name");
  assert.equal(long.comparisons, 3);
  assert.deepEqual(
    long.pairs.map((p) => [...tuple(p), p.distance]),
    [
      [3, 4, 1],
      [2, 3, 2],
    ],
  );
});

test("Różne prefiksy nie są porównywane", () => {
  const r = findSimilar(names(["abcdefgh", "bbcdefgh", "cbcdefgh"]), "name");
  assert.equal(r.comparisons, 0);
  assert.deepEqual(r.pairs, []);
});

test("Długości 4, 5, 100 i 101", () => {
  const len = (n, tail = "") => "a".repeat(n - tail.length) + tail;
  assert.equal(findSimilar(names([len(4), len(4)]), "name").comparisons, 0);
  const five = findSimilar(names([len(5), len(5)]), "name");
  assert.equal(five.comparisons, 1);
  assert.deepEqual(five.pairs.map(tuple), [[2, 3]]);
  const hundred = findSimilar(names([len(100), len(100)]), "name");
  assert.equal(hundred.comparisons, 1);
  assert.equal(hundred.skippedLong, 0);
  assert.deepEqual(
    hundred.pairs.map((p) => p.similarity),
    [1],
  );
  const over = findSimilar(names([len(101), len(101), len(100)]), "name");
  assert.equal(over.skippedLong, 2);
  assert.equal(over.comparisons, 0);
  assert.deepEqual(over.pairs, []);
});

test("Punkty kodowe Unicode, nie jednostki UTF-16", () => {
  const smile = "\u{1F600}";
  assert.equal(findSimilar(names([smile.repeat(4), smile.repeat(4)]), "name").comparisons, 0);
  assert.equal(findSimilar(names([smile.repeat(5), smile.repeat(5)]), "name").comparisons, 1);
  const r = findSimilar(names([smile.repeat(9) + "a", smile.repeat(9) + "b"]), "name");
  assert.equal(r.pairs[0].distance, 1);
  assert.equal(r.pairs[0].similarity, 0.9);
});

test("Sortowanie i remisy", () => {
  const z = "z".repeat(20);
  const r = findSimilar(
    names([
      "abcdefghij", // 2
      "q".repeat(20), // 3
      "abcdefghik", // 4: z 2 odległość 1/10
      "q".repeat(18) + "zz", // 5: z 3 odległość 2/20 (to samo podobieństwo 0,9)
      z, // 6
      "z".repeat(19) + "y", // 7: z 6 odległość 1/20 (0,95)
    ]),
    "name",
  );
  assert.deepEqual(r.pairs.map(tuple), [
    [6, 7],
    [2, 4],
    [3, 5],
  ]);
  assert.deepEqual(
    r.pairs.map((p) => p.similarity),
    [0.95, 0.9, 0.9],
  );
});

test("Remisy w jednej grupie: rosnąco po left, potem right", () => {
  const r = findSimilar(names(["abcdefghij", "abcdefghik", "abcdefghil"]), "name");
  assert.deepEqual(r.pairs.map(tuple), [
    [2, 3],
    [2, 4],
    [3, 4],
  ]);
});

test("Tylko 20 najlepszych par", () => {
  // 8 identycznych (28 par, sim 1) i 8 z odległością 1 w innej grupie
  const rows = [
    ...Array.from({ length: 8 }, () => "abcdefghij"),
    ...Array.from({ length: 8 }, (_, i) => "xyabcdefg" + String.fromCharCode(97 + i) + "k"),
  ];
  const r = findSimilar(names(rows), "name");
  assert.equal(r.pairs.length, 20);
  assert.equal(r.truncated, false);
  assert.ok(r.pairs.every((p) => p.similarity === 1));
  assert.deepEqual(r.pairs.map(tuple).slice(0, 3), [
    [2, 3],
    [2, 4],
    [2, 5],
  ]);
});

test("142 identyczne nazwy: budżet 10000, truncated, 20 wyników", () => {
  const r = findSimilar(names(Array.from({ length: 142 }, () => "Jan Kowalski")), "name");
  assert.equal((142 * 141) / 2, 10011);
  assert.equal(r.comparisons, 10000);
  assert.equal(r.truncated, true);
  assert.equal(r.pairs.length, 20);
  assert.deepEqual(
    r.pairs.map(tuple),
    Array.from({ length: 20 }, (_, i) => [2, 3 + i]),
  );
});

test("Dokładnie 10000 porównań (141 + 16 + 5 par) nie ustawia truncated", () => {
  const group = (prefix, n) => Array.from({ length: n }, () => prefix + "xxxxxx");
  const values = [
    ...group("aa", 141),
    ...group("bb", 16),
    ...group("cc", 5),
    "dxxxxxxx",
    "exxxxxxx",
  ];
  assert.equal((141 * 140) / 2 + (16 * 15) / 2 + (5 * 4) / 2, 10000);
  const r = findSimilar(names(values), "name");
  assert.equal(r.comparisons, 10000);
  assert.equal(r.truncated, false);
  assert.equal(r.pairs.length, 20);
  // wiersze przemieszane: wynik zależy od grup, nie od sąsiedztwa
  const shuffled = values
    .map((v, i) => [(i * 37) % values.length, v])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
  const s = findSimilar(names(shuffled), "name");
  assert.equal(s.comparisons, 10000);
  assert.equal(s.truncated, false);
  // jedna wartość więcej w ostatniej grupie daje 5 dodatkowych par poza budżetem
  const more = findSimilar(names([...values, "ccxxxxxx"]), "name");
  assert.equal(more.comparisons, 10000);
  assert.equal(more.truncated, true);
});

test("Brak mutacji danych wejściowych", () => {
  const data = deepFreeze(sampleA());
  const before = structuredClone(sampleA());
  assert.doesNotThrow(() => findSimilar(data, "customer"));
  assert.deepEqual(data, before);
  const big = deepFreeze(names(Array.from({ length: 30 }, () => "Jan Kowalski")));
  assert.doesNotThrow(() => findSimilar(big, "name"));
});
