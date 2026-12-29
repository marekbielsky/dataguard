import test from "node:test";
import assert from "node:assert/strict";
import { createService, localOperator } from "./index.ts";
const version = {
  datasetVersionId: "a",
  headers: ["email", "nazwa niestandardowa"],
  inspectionId: "i",
  aiStatus: "NOT_REQUESTED",
};
const ports = {
  version: (id) => ({ ...version, datasetVersionId: id }),
  inspection: () => ({
    id: "i",
    report: {
      analysis: { profiles: version.headers.map((column) => ({ column, format: "TEXT" })) },
    },
  }),
};
test("jedno aktywne żądanie na wersję i jawne ponowienie", async () => {
  let calls = 0;
  const service = createService({
    ...ports,
    classify: async (input) => {
      calls++;
      assert.deepEqual(
        input.map((c) => c.alias),
        ["EMAIL", "UNKNOWN"],
      );
      return calls === 1
        ? { status: "FAILED", code: "TIMEOUT" }
        : { status: "COMPLETED", model: "fake", columns: [] };
    },
  });
  assert.equal(service.get("a").status, "NOT_REQUESTED");
  const task = service.start("a", true);
  assert.equal((await service.start("a", true)).status, "PROCESSING");
  assert.equal((await task).status, "FAILED");
  const result = await service.start("a", true);
  assert.equal(result.status, "COMPLETED");
  assert.deepEqual(await service.start("a", true), result);
  assert.equal(service.get("b").status, "NOT_REQUESTED");
  assert.equal(calls, 2);
  assert.equal(version.aiStatus, "NOT_REQUESTED");
});
test("warunki wstępne przed wywołaniem", async () => {
  let calls = 0;
  const run = (changes, enabled = true) =>
    createService({
      ...ports,
      ...changes,
      classify: async () => {
        calls++;
      },
    }).start("a", enabled);
  assert.equal((await run({}, false)).status, "DISABLED");
  assert.equal((await run({ inspection: () => null })).code, "REPORT_MISSING");
  assert.equal(
    (await run({ version: () => ({ ...version, headers: Array(21).fill("a") }) })).code,
    "COLUMN_LIMIT",
  );
  assert.equal(localOperator(new Request("https://remote.invalid")), false);
  assert.equal(calls, 0);
});
