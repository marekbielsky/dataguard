import assert from "node:assert/strict";
import test from "node:test";
import { dimensions } from "./dimensions.ts";
import { assessQuality } from "./assess-quality.ts";
import { analyzeInspectionFile } from "../server/analyze-inspection.ts";
const check = (headers, rows) => {
  const data = { headers, rows };
  return dimensions(data, assessQuality(data, "id"), new Date("2026-03-31T23:59:59Z"));
};
test("profil demo liczy każdy wymiar z właściwym mianownikiem", () => {
  const d = check(
    ["id", "status", "start_date", "end_date", "updated_at"],
    [
      ["1", "ACTIVE", "2026-02-01", "2026-02-01", "2026-03-01"],
      ["1", "INACTIVE", "2026-03-02", "2026-03-01", "2026-02-28"],
      ["2", "UNKNOWN", "2026-02-29", "2026-03-31", "2026-04-01"],
      ["3", " ", "bad", "2026-03-31", "2026-03-31"],
      ["4", "", "", "", "2026-02-30"],
    ],
  );
  assert.equal(d.accuracy.ratio, 2 / 3);
  assert.equal(d.consistency.ratio, 1 / 4);
  assert.equal(d.timeliness.ratio, 2 / 5);
  assert.equal(d.completeness.ratio, 21 / 25);
  assert.equal(d.uniqueness.ratio, 4 / 5);
});
test("brak kolumn i pusty pomiar mają różne powody", () => {
  const d = check(["status"], [[" "]]);
  assert.equal(d.accuracy.unavailable, "NO_VALUES");
  assert.equal(d.timeliness.unavailable, "MISSING_COLUMN");
  assert.equal(d.uniqueness.unavailable, "MISSING_COLUMN");
  assert.equal(d.consistency.ratio, null);
  assert.equal(d.accuracy.ratio, null);
});
test("wspólna analiza inspekcji i katalogu zwraca pięć wymiarów", async () => {
  const csv = new File(["id,status\n1,ACTIVE\n"], "demo.csv");
  const { analyzed } = await analyzeInspectionFile(csv);
  assert.equal(Object.keys(analyzed.report.dimensions).length, 5);
  assert.equal(analyzed.report.dimensions.accuracy.ratio, 1);
});

test("zapis i odczyt raportu zachowują niezależne kopie metryk", async () => {
  const { createInspectionStore } = await import("../storage/create-inspection-store.ts");
  const store = createInspectionStore({ nextId: () => "report", now: () => "2026-03-31" });
  const { analyzed } = await analyzeInspectionFile(new File(["id,status\n1,ACTIVE\n"], "demo.csv"));
  const saved = store.save({
    filename: "demo.csv",
    report: analyzed.report,
    recommendations: analyzed.recommendations,
  });
  saved.inspection.report.dimensions.accuracy.ratio = 0;
  assert.equal(store.get("report").report.dimensions.accuracy.ratio, 1);
});
