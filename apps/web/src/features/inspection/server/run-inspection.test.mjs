/**
 * Testy end-to-end pipeline'u PR #14 (bez HTTP):
 * bytes/File → UTF-8 → parseCsv → assessQuality → profileColumns
 * → buildRecommendations → store.save/get
 *
 * Składa te same moduły co run-inspection.ts (Node ESM wymaga
 * rozszerzeń .ts przy --experimental-strip-types; Next bundluje
 * run-inspection.ts osobno — pokrycie HTTP w http-a-h.test.mjs).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { KEY_COLUMN, MAX_FILE_BYTES } from "../contract.ts";
import { parseCsv } from "../import/parse-csv.ts";
import { assessQuality } from "../quality/assess-quality.ts";
import { profileColumns } from "../analysis/profile/index.ts";
import { buildRecommendations } from "../recommendations/build-recommendations.ts";
import { createInspectionStore } from "../storage/create-inspection-store.ts";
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
  csvFile,
  assertCaseA,
  assertCaseB,
  assertCaseC,
  assertCaseD,
  assertCaseE,
  assertCaseF,
  assertCaseHOnlyId,
  assertCaseHUpperId,
} from "./pr14-fixtures.mjs";

function createStore() {
  let n = 0;
  return createInspectionStore({
    nextId: () => `t-${++n}`,
    now: () => `2026-12-20T12:00:${String(n).padStart(2, "0")}.000Z`,
  });
}

/** Odpowiednik runInspection z wstrzykniętym magazynem. */
async function runPipeline(file, store) {
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { ok: false, code: "INVALID_ENCODING" };
  }

  const parsed = parseCsv(text);
  if (!parsed.ok) {
    return parsed.record === undefined
      ? { ok: false, code: parsed.code }
      : { ok: false, code: parsed.code, record: parsed.record };
  }

  const quality = assessQuality(parsed.dataset, KEY_COLUMN);
  const profiles = profileColumns(parsed.dataset);
  const report = { ...quality, analysis: { profiles } };
  const recommendations = buildRecommendations(report.issues);

  const saved = store.save({
    filename: file.name || "plik.csv",
    report,
    recommendations,
  });

  return saved.ok ? { ok: true, inspection: saved.inspection } : { ok: false, code: saved.code };
}

async function inspect(store, content, name = "sample.csv") {
  return runPipeline(csvFile(content, name), store);
}

async function inspectOk(store, content, name) {
  const result = await inspect(store, content, name);
  assert.equal(result.ok, true, `oczekiwano ok, dostano ${JSON.stringify(result)}`);
  return result.inspection;
}

test("A — happy path: metryki 100%, EMAIL 8/9 wyjątek rekord 9", async () => {
  const store = createStore();
  const inspection = await inspectOk(store, CSV_A, "A.csv");
  assertCaseA(assert, inspection);
  assert.deepEqual(store.get(inspection.id), inspection);
});

test("B — EMAIL 9/9; ponowny odczyt A po ID zachowuje wyjątek", async () => {
  const store = createStore();
  const a = await inspectOk(store, CSV_A, "A.csv");
  const b = await inspectOk(store, CSV_B, "B.csv");
  assertCaseB(assert, b);
  assert.notEqual(a.id, b.id);
  const aAgain = store.get(a.id);
  assert.ok(aAgain);
  assertCaseA(assert, aAgain);
  assert.equal(aAgain.createdAt, a.createdAt);
  assert.deepEqual(aAgain, a);
});

test("C — PHONE 9/9 i NUMBER z wartością ujemną", async () => {
  assertCaseC(assert, await inspectOk(createStore(), CSV_C, "C.csv"));
});

test("D — braki, duplikaty, UNKNOWN name, dwa zalecenia", async () => {
  assertCaseD(assert, await inspectOk(createStore(), CSV_D, "D.csv"));
});

test("E — BOM/CRLF/cytaty: 17/18, EMAIL 4/5 wyjątek [6]", async () => {
  assertCaseE(assert, await inspectOk(createStore(), CSV_E, "E.csv"));
});

test("F — 1000 wierszy, 7000/7000, sześć profili ISO", async () => {
  assertCaseF(assert, await inspectOk(createStore(), buildCsvF(), "F-check40-iso.csv"));
});

test("G — ROW_WIDTH record 3; błąd wejścia nic nie zapisuje", async () => {
  const store = createStore();
  const before = await inspectOk(store, CSV_A, "marker.csv");
  const result = await inspect(store, CSV_G, "G.csv");
  assert.deepEqual(result, { ok: false, code: "ROW_WIDTH", record: 3 });
  assert.equal("inspection" in result, false);
  assert.deepEqual(store.get(before.id), before);
  assert.equal(store.get("t-2"), null);
});

test("G — pusty / zły UTF-8 / limit / NO_ROWS / INVALID_HEADER / BAD_CSV", async () => {
  const store = createStore();
  assert.deepEqual(await inspect(store, "", "empty.csv"), { ok: false, code: "EMPTY_FILE" });
  assert.deepEqual(await inspect(store, "id,name\n", "header-only.csv"), {
    ok: false,
    code: "NO_ROWS",
  });
  assert.deepEqual(await inspect(store, ",name\n1,A", "bad-header.csv"), {
    ok: false,
    code: "INVALID_HEADER",
    record: 1,
  });
  assert.deepEqual(await inspect(store, 'id,name\n1,"A', "bad-quote.csv"), {
    ok: false,
    code: "BAD_CSV",
    record: 2,
  });

  const huge = new Uint8Array(MAX_FILE_BYTES + 1);
  huge.fill(0x61);
  assert.deepEqual(await runPipeline(csvFile(huge, "huge.csv"), store), {
    ok: false,
    code: "FILE_TOO_LARGE",
  });

  assert.deepEqual(
    await runPipeline(csvFile(new Uint8Array([0xff, 0xfe, 0x00, 0x01]), "bin.csv"), store),
    { ok: false, code: "INVALID_ENCODING" },
  );

  // Żaden błąd nie dodał wpisu.
  assert.equal(store.get("t-1"), null);
});

test("H — wyłącznie id → profiles []; ID wielkie → NUMBER + MISSING_KEY_COLUMN", async () => {
  const store = createStore();
  assertCaseHOnlyId(assert, await inspectOk(store, CSV_H_ONLY_ID, "H-id.csv"));
  assertCaseHUpperId(assert, await inspectOk(store, CSV_H_ID_UPPER, "H-ID.csv"));
});

test("Pipeline: profil nie zmienia issues; recommendations 1:1; izolacja kopii", async () => {
  const store = createStore();
  const inspection = await inspectOk(store, CSV_D, "D2.csv");
  assert.equal(inspection.recommendations.length, inspection.report.issues.length);
  inspection.report.issues.forEach((issue, i) => {
    assert.equal(inspection.recommendations[i].code, issue.code);
    assert.equal(inspection.recommendations[i].column, issue.column);
    assert.deepEqual(inspection.recommendations[i].records, issue.records);
  });
  inspection.report.analysis.profiles[0].exceptions.push(99);
  const fresh = store.get(inspection.id);
  assert.deepEqual(fresh.report.analysis.profiles[0].exceptions, []);
});
