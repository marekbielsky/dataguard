import test from "node:test";
import assert from "node:assert/strict";
import { createRequestStore } from "./create-request-store.ts";

function subject() {
  return {
    datasetId: "d1",
    datasetVersionId: "v1",
    version: 1,
    name: "T",
    ownerId: "U-02",
    stewardId: "U-03",
    visibility: "CATALOG",
    personalDataStatus: "UNDETERMINED",
    inspectionId: "i1",
    source: "CATALOG",
  };
}

function baseRequest(over = {}) {
  return {
    requestId: "r1",
    applicantId: "U-01",
    status: "DRAFT",
    revision: 1,
    createdAt: "t0",
    updatedAt: "t0",
    fields: {
      datasetVersionId: "v1",
      intendedUse: "",
      usageScope: "",
      justification: "",
      riskNotes: "",
      inspectionId: null,
      assessmentId: null,
    },
    subject: subject(),
    riskEvidence: null,
    submission: null,
    history: [
      {
        eventId: "e1",
        requestId: "r1",
        actorId: "U-01",
        actorRole: "APPLICANT",
        occurredAt: "t0",
        action: "CREATED",
        fromStatus: null,
        toStatus: "DRAFT",
        previousDatasetVersionId: null,
        datasetVersionId: "v1",
        datasetId: "d1",
        previousDatasetId: null,
        changedFields: ["datasetVersionId"],
        revision: 1,
        message: "ok",
      },
    ],
    ...over,
  };
}

test("F05 — duplicate eventId w history → ID_COLLISION", () => {
  const store = createRequestStore({
    nextId: () => "x",
    now: () => "t",
  });
  const dup = baseRequest({
    history: [
      baseRequest().history[0],
      { ...baseRequest().history[0], eventId: "e1", revision: 2, action: "UPDATED" },
    ],
  });
  const bad = store.saveNew(dup);
  assert.equal(bad.ok, false);
  assert.equal(bad.code, "ID_COLLISION");
});

test("F05 — unikalne eventId OK", () => {
  const store = createRequestStore({
    nextId: () => "x",
    now: () => "t",
  });
  const ok = store.saveNew(baseRequest());
  assert.equal(ok.ok, true);
});
