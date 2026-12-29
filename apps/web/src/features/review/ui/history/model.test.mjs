import test from "node:test";
import assert from "node:assert/strict";
import { timeline } from "./model.ts";
test("order by revision on tied timestamps, rejection ends workflow", () => {
  const history = [2, 1].map((revision) => ({
    revision,
    occurredAt: "2026-01-01",
    reason: "<b>tekst</b>",
  }));
  const result = timeline({ status: "REJECTED", history, remaining: ["DPO"] });
  assert.deepEqual(result.remaining, []);
  assert.deepEqual(
    result.decisions.map((d) => d.revision),
    [1, 2],
  );
  assert.equal(result.decisions[0].reason, "<b>tekst</b>");
});
test("pending roles stay separate", () => {
  for (const extra of [[], ["DPO"]]) {
    const remaining = ["OWNER", "DATA_STEWARD", "COMPLIANCE_OFFICER", ...extra];
    assert.deepEqual(timeline({ status: "PENDING", history: [], remaining }), {
      decisions: [],
      remaining,
    });
  }
});
