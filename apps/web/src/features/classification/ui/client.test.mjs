import test from "node:test";
import assert from "node:assert/strict";
import { loadAnalysis } from "./client.ts";
import { assessSignals } from "../../privacy-signals/index.ts";
test("jawna analiza i odczyt tej samej wersji bez danych klienta", async () => {
  const signal = new AbortController().signal;
  const version = {
    datasetVersionId: "v1",
    headers: ["a"],
    contacts: [],
    personalDataStatus: "NO",
  };
  for (const category of ["PERSONAL", "UNKNOWN"]) {
    const mock = async (path, init) => {
      assert.equal(path, "/api/classifications/v1");
      assert.equal(init.body, undefined);
      assert.equal(
        init.headers["X-DataGuard-Confirm"],
        init.method === "POST" ? "classify" : undefined,
      );
      return Response.json({
        status: "COMPLETED",
        datasetVersionId: "v1",
        columns: [{ id: "c1", categories: [category], reason: "<b>demo</b>" }],
      });
    };
    const created = await loadAnalysis("v1", "POST", signal, mock);
    assert.deepEqual(await loadAnalysis("v1", "GET", signal, mock), created);
    assert.equal(assessSignals(version, created).requiresExplanation, category === "PERSONAL");
  }
  await assert.rejects(
    loadAnalysis("v2", "GET", signal, async () => Response.json({ datasetVersionId: "v1" })),
    /VERSION_MISMATCH/,
  );
});
