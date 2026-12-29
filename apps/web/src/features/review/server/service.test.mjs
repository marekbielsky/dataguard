import test from "node:test";
import assert from "node:assert/strict";
import { createReviews } from "./service.ts";
const request = {
  requestId: "r",
  applicantId: "U-01",
  status: "SUBMITTED",
  submission: { subject: { ownerId: "U-02", stewardId: "U-03", personalDataStatus: "NO" } },
};
const command = { actorId: "U-02", action: "APPROVE", reason: "demo", expectedRevision: 0 };
test("rewizja i bramka przed ostatnią zgodą", async () => {
  const snapshot = structuredClone(request);
  const service = createReviews(
    () => request,
    (_, s) => (s.remaining.length === 1 ? ["CHECKS_PENDING"] : []),
  );
  const results = await Promise.all(
    [0, 1].map(() => Promise.resolve().then(() => service.decide("r", command))),
  );
  assert.deepEqual(
    results.map((r) => r.ok),
    [true, false],
  );
  assert.equal(results[1].code, "STALE_REVISION");
  const next = service.decide("r", { ...command, actorId: "U-03", expectedRevision: 1 });
  assert.deepEqual(next.blockers, ["CHECKS_PENDING"]);
  const last = { ...command, actorId: "U-04", expectedRevision: 2 };
  assert.equal(service.decide("r", last).code, "BLOCKED");
  assert.equal(service.decide("r", { ...last, action: "REJECT" }).state.status, "REJECTED");
  assert.deepEqual(request, snapshot);
});
test("brak eskalacji roli z danych klienta", () => {
  const service = createReviews(
    () => request,
    () => [],
  );
  assert.equal(
    service.decide("r", { ...command, actorId: "U-03", role: "OWNER" }).code,
    "WRONG_STAGE",
  );
  assert.equal(service.decide("r", { ...command, actorId: "other" }).code, "FORBIDDEN");
  assert.equal(
    createReviews(
      () => null,
      () => [],
    ).decide("r", command).code,
    "NOT_FOUND",
  );
  assert.equal(
    createReviews(
      () => ({ ...request, status: "DRAFT" }),
      () => [],
    ).decide("r", command).code,
    "DRAFT",
  );
});
