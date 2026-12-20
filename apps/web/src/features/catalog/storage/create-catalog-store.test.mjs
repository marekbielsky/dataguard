import test from "node:test";
import assert from "node:assert/strict";
import { createCatalogStore } from "./create-catalog-store.ts";

const metric = (n, d) => ({ numerator: n, denominator: d, ratio: d === 0 ? null : n / d });

function baseInput(over = {}) {
  return {
    name: "Zamówienia demo",
    description: "",
    declaredOrigin: "Syntetyczny eksport",
    processingDescription: "Próbka wygenerowana",
    ownerId: "U-02",
    stewardId: "U-03",
    visibility: "RESTRICTED",
    personalDataStatus: "UNDETERMINED",
    inspectionId: "insp-1",
    filename: "A.csv",
    headers: ["id", "customer", "email", "amount"],
    rowCount: 9,
    columnCount: 4,
    quality: {
      completeness: metric(36, 36),
      uniqueness: metric(9, 9),
    },
    contacts: [
      {
        column: "email",
        label: "EMAIL",
        matched: 8,
        total: 9,
        headerMatch: true,
        score: 41 / 45,
      },
    ],
    ...over,
  };
}

function storeFactory() {
  let n = 0;
  return createCatalogStore({
    nextId: () => `id-${++n}`,
    now: () => `2026-12-20T15:00:${String(n).padStart(2, "0")}.000Z`,
  });
}

test("nowy zbiór: wersja 1, RESTRICTED/UNDETERMINED, latestVersionId", () => {
  const store = storeFactory();
  const saved = store.saveVersion(baseInput());
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.version.version, 1);
  assert.equal(saved.version.visibility, "RESTRICTED");
  assert.equal(saved.version.personalDataStatus, "UNDETERMINED");
  assert.equal(saved.version.aiStatus, "NOT_REQUESTED");
  assert.equal(saved.dataset.latestVersionId, saved.version.datasetVersionId);
  assert.equal(saved.dataset.ownerId, "U-02");
  assert.deepEqual(store.list().length, 1);
});

test("druga wersja: ten sam datasetId, nowy UUID, snapshot v1 nietknięty", () => {
  const store = storeFactory();
  const v1 = store.saveVersion(baseInput({ inspectionId: "i1" }));
  assert.equal(v1.ok, true);
  if (!v1.ok) return;
  const v2 = store.saveVersion(
    baseInput({
      datasetId: v1.dataset.datasetId,
      ownerId: "U-02",
      name: "Zamówienia v2",
      declaredOrigin: "Inne źródło",
      inspectionId: "i2",
      contacts: [
        {
          column: "email",
          label: "EMAIL",
          matched: 9,
          total: 9,
          headerMatch: true,
          score: 1,
        },
      ],
    }),
  );
  assert.equal(v2.ok, true);
  if (!v2.ok) return;
  assert.equal(v2.version.version, 2);
  assert.notEqual(v2.version.datasetVersionId, v1.version.datasetVersionId);
  assert.equal(v2.dataset.latestVersionId, v2.version.datasetVersionId);

  const old = store.getVersion(v1.version.datasetVersionId);
  assert.ok(old);
  assert.equal(old.declaredOrigin, "Syntetyczny eksport");
  assert.equal(old.contacts[0].matched, 8);
  assert.equal(old.version, 1);

  const detail = store.getDataset(v1.dataset.datasetId);
  assert.ok(detail);
  assert.equal(detail.versions[0].version, 2);
  assert.equal(detail.versions[1].version, 1);
});

test("zmiana ownerId przy nowej wersji jest odrzucana", () => {
  const store = storeFactory();
  const v1 = store.saveVersion(baseInput());
  assert.equal(v1.ok, true);
  if (!v1.ok) return;
  const bad = store.saveVersion(
    baseInput({ datasetId: v1.dataset.datasetId, ownerId: "U-99", inspectionId: "x" }),
  );
  assert.deepEqual(bad, { ok: false, code: "INVALID_INPUT", field: "ownerId" });
  assert.equal(store.getDataset(v1.dataset.datasetId)?.versions.length, 1);
});

test("nieznany datasetId → NOT_FOUND, bez nowego zbioru", () => {
  const store = storeFactory();
  const bad = store.saveVersion(baseInput({ datasetId: "missing" }));
  assert.deepEqual(bad, { ok: false, code: "NOT_FOUND", field: "datasetId" });
  assert.equal(store.list().length, 0);
});

test("izolacja: mutacja wejścia i wyniku nie psuje GET", () => {
  const store = storeFactory();
  const input = baseInput();
  const saved = store.saveVersion(input);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  input.headers.push("hack");
  input.contacts[0].matched = 0;
  input.quality.completeness.numerator = 0;
  saved.version.headers.push("x");
  saved.version.contacts[0].score = 0;
  saved.version.quality.uniqueness.numerator = -1;
  const list = store.list();
  list[0].latestVersion.contacts = [];

  const again = store.getVersion(saved.version.datasetVersionId);
  assert.ok(again);
  assert.deepEqual(again.headers, ["id", "customer", "email", "amount"]);
  assert.equal(again.contacts[0].matched, 8);
  assert.equal(again.quality.completeness.numerator, 36);
  assert.ok(!JSON.stringify(again).includes("a@example.org"));
});

test("CAPACITY przy limicie wersji", () => {
  let n = 0;
  const store = createCatalogStore({
    nextId: () => `c-${++n}`,
    now: () => "2026-12-20T00:00:00.000Z",
    maxVersions: 1,
  });
  assert.equal(store.saveVersion(baseInput()).ok, true);
  assert.deepEqual(store.saveVersion(baseInput({ name: "drugi" })), {
    ok: false,
    code: "CAPACITY",
  });
});

test("strip pól spoza kontraktu na contacts/quality", () => {
  const store = storeFactory();
  const input = baseInput();
  input.contacts[0].raw = "a@example.org";
  input.extra = true;
  const saved = store.saveVersion(input);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  const json = JSON.stringify(saved.version);
  assert.ok(!json.includes("a@example.org"));
  assert.ok(!json.includes('"raw"'));
  assert.ok(!json.includes("extra"));
  assert.deepEqual(Object.keys(saved.version.contacts[0]).sort(), [
    "column",
    "headerMatch",
    "label",
    "matched",
    "score",
    "total",
  ]);
});

test("F04 — datasetId === datasetVersionId → ID_COLLISION", () => {
  let n = 0;
  const store = createCatalogStore({
    nextId: () => "same-id",
    now: () => "2026-12-20T00:00:00.000Z",
  });
  const bad = store.saveVersion(baseInput());
  assert.equal(bad.ok, false);
  assert.equal(bad.code, "ID_COLLISION");
  assert.equal(store.list().length, 0);
  void n;
});
