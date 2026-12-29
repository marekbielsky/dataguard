import assert from "node:assert/strict";
import test from "node:test";
import { startReview, nextReview } from "./index.ts";
const start = (personalDataStatus) =>
  startReview("r", "U-01", { ownerId: "U-02", stewardId: "U-03", personalDataStatus });
const command = {
  requestId: "r",
  expectedRevision: 0,
  actorId: "U-02",
  role: "OWNER",
  action: "APPROVE",
  reason: "  Dane sprawdzone  ",
  occurredAt: "2026-01-01T00:00:00Z",
};
for (const [status, count] of [
  ["NO", 3],
  ["YES", 4],
  ["UNDETERMINED", 4],
]) {
  test("pełna ścieżka " + status, () => {
    let state = start(status);
    for (let i = 0; i < count; i++) {
      Object.freeze(state.history);
      Object.freeze(state.remaining);
      Object.freeze(state);
      const role = ["OWNER", "DATA_STEWARD", "COMPLIANCE_OFFICER", "DPO"][i];
      const actorId = "U-0" + (i + 2);
      const result = nextReview(state, { ...command, role, actorId, expectedRevision: i });
      assert.equal(result.ok, true);
      assert.equal(state.history.length, i);
      state = result.state;
      assert.equal(state.status, i === count - 1 ? "APPROVED" : "PENDING");
      assert.equal(state.history.at(-1).role, role);
      assert.equal(state.history.at(-1).actorId, actorId);
      assert.equal(state.history.at(-1).reason, "Dane sprawdzone");
      assert.equal(state.history.at(-1).occurredAt, command.occurredAt);
    }
    assert.equal(nextReview(state, { ...command, expectedRevision: count }).code, "FINAL");
  });
}
test("odmowa kończy proces", () => {
  const { state } = nextReview(start("YES"), { ...command, action: "REJECT" });
  assert.equal(state.status, "REJECTED");
  assert.deepEqual(state.remaining, []);
  assert.equal(nextReview(state, { ...command, expectedRevision: 1 }).code, "FINAL");
});
test("odrzuć błędne polecenia bez zapisu", () => {
  const initial = start("YES");
  for (const [delta, code] of [
    [{ actorId: "U-01" }, "FORBIDDEN"],
    [{ actorId: "U-03" }, "FORBIDDEN"],
    [{ role: "DPO" }, "WRONG_STAGE"],
    [{ reason: " " }, "INVALID_DECISION"],
    [{ expectedRevision: 1 }, "STALE_REVISION"],
    [{ requestId: "other" }, "INVALID_REQUEST"],
  ]) {
    assert.deepEqual(nextReview(initial, { ...command, ...delta }), { ok: false, code });
  }
  const { state } = nextReview(initial, command);
  assert.equal(
    nextReview(state, { ...command, expectedRevision: 1, role: "DATA_STEWARD" }).code,
    "FORBIDDEN",
  );
  assert.equal(nextReview({ ...initial, applicantId: "U-02" }, command).code, "FORBIDDEN");
});
