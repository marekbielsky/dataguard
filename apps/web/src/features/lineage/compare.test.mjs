import test from "node:test";
import assert from "node:assert/strict";
import { compareVersions } from "./compare.ts";
const v1 = {
  datasetId: "demo",
  version: 1,
  headers: ["id", "name", "status"],
  rowCount: 5,
  stewardId: "A",
  declaredOrigin: "CSV",
};
const v2 = {
  ...v1,
  version: 2,
  headers: ["name", "id", "date"],
  rowCount: 4,
  stewardId: "B",
  declaredOrigin: "API",
};
const v3 = { ...v2, version: 3 };
const versions = Object.freeze([v3, { ...v1, datasetId: "foreign" }, v2, v1]);
test("wybrana wersja ma bezpośredniego poprzednika w tym samym zbiorze", () => {
  const { history, change } = compareVersions(v2, versions);
  assert.deepEqual(history, [v1, v2, v3]);
  assert.equal(change.previous, 1);
  assert.deepEqual(change.added, ["date"]);
  assert.deepEqual(change.removed, ["status"]);
  assert.equal(change.records, -1);
  assert.deepEqual(
    change.metadata.map((x) => x.field),
    ["declaredOrigin", "stewardId"],
  );
});
test("pierwsza wersja bez poprzednika, kolejność kolumn bez znaczenia", () => {
  assert.equal(compareVersions(v1, versions).change, null);
  const { change } = compareVersions({ ...v2, headers: [...v1.headers].reverse() }, versions);
  assert.deepEqual(change.added, []);
  assert.deepEqual(change.removed, []);
});
