import test from "node:test";
import assert from "node:assert/strict";
import { options, messages } from "./model.ts";
test("draft, blocked approval, rejection and final approval", () => {
  assert.match(messages.DRAFT, /Złóż/);
  const view = {
    state: { status: "PENDING" },
    actions: ["APPROVE", "REJECT"],
    blockers: ["REPORT_MISSING"],
  };
  assert.deepEqual(options(view), ["REJECT"]);
  for (const status of ["REJECTED", "APPROVED"])
    assert.deepEqual(options({ ...view, state: { status } }), []);
});
