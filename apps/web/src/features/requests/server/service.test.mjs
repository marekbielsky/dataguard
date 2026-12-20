import test from "node:test";
import assert from "node:assert/strict";
import { createRequestStore } from "../storage/create-request-store.ts";
import { createDemoPorts, resolveDemoActor, DEMO_SUBJECTS } from "./demo-ports.ts";
import { createRequest, patchRequest, submitRequest } from "./service.ts";

function deps() {
  let n = 0;
  const store = createRequestStore({
    nextId: () => `id-${++n}`,
    now: () => `2026-12-20T18:00:${String(n).padStart(2, "0")}.000Z`,
  });
  return {
    store,
    ports: createDemoPorts(),
    resolveActor: resolveDemoActor,
    nextId: () => `id-${++n}`,
    now: () => `2026-12-20T18:00:${String(n).padStart(2, "0")}.000Z`,
  };
}

const A = DEMO_SUBJECTS[0];
const A2 = DEMO_SUBJECTS[1];
const B = DEMO_SUBJECTS[2];
const C = DEMO_SUBJECTS[3];

const full = {
  intendedUse: "Prognoza obciążenia",
  usageScope: "Zespół analityki; agregaty; test; 30 dni",
  justification: "Planowanie zasobów",
  riskNotes: "Wyłącznie agregaty; ręczny przegląd",
};

test("A — T01 T02 T03 telemetria U-01", async () => {
  const d = deps();
  const c = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: A.datasetVersionId } },
    d,
  );
  assert.equal(c.ok, true);
  assert.equal(c.request.status, "DRAFT");
  assert.equal(c.request.revision, 1);

  const badSubmit = await submitRequest(
    c.request.requestId,
    { actorId: "U-01", expectedRevision: 1 },
    d,
  );
  assert.equal(badSubmit.ok, false);
  assert.equal(badSubmit.code, "INCOMPLETE_REQUEST");

  const p = await patchRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: 1,
      changes: { ...full, inspectionId: A.inspectionId, assessmentId: null },
    },
    d,
  );
  assert.equal(p.ok, true);
  assert.equal(p.request.revision, 2);

  const s = await submitRequest(c.request.requestId, { actorId: "U-01", expectedRevision: 2 }, d);
  assert.equal(s.ok, true);
  assert.equal(s.request.status, "SUBMITTED");
  assert.equal(s.request.revision, 3);
  assert.equal(s.request.history.length, 3);
  assert.deepEqual(s.request.submission.expectedReviewRoles, [
    "DATA_STEWARD",
    "COMPLIANCE_OFFICER",
  ]);
  assert.equal(s.request.submission.riskEvidence, null);
});

test("B — zgłoszenia DPO w rolach", async () => {
  const d = deps();
  const c = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: B.datasetVersionId } },
    d,
  );
  const p = await patchRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: 1,
      changes: { ...full, inspectionId: B.inspectionId },
    },
    d,
  );
  const s = await submitRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: p.request.revision,
    },
    d,
  );
  assert.equal(s.ok, true);
  assert.ok(s.request.submission.expectedReviewRoles.includes("DPO"));
});

test("C — zmiana na A2 czyści raport; submit bez raportu 409", async () => {
  const d = deps();
  const c = await createRequest(
    {
      actorId: "U-01",
      fields: { datasetVersionId: A.datasetVersionId, inspectionId: A.inspectionId },
    },
    d,
  );
  const p = await patchRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: 1,
      changes: { datasetVersionId: A2.datasetVersionId },
    },
    d,
  );
  assert.equal(p.ok, true);
  assert.equal(p.request.fields.inspectionId, null);
  assert.equal(p.request.fields.assessmentId, null);

  await patchRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: p.request.revision,
      changes: full,
    },
    d,
  );
  const after = d.store.get(c.request.requestId);
  const s = await submitRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: after.revision,
    },
    d,
  );
  assert.equal(s.code, "REPORT_REQUIRED");
});

test("D — własne / RESTRICTED / cudzy PATCH", async () => {
  const d = deps();
  const own = await createRequest(
    { actorId: "U-02", fields: { datasetVersionId: A.datasetVersionId } },
    d,
  );
  assert.equal(own.code, "FORBIDDEN");

  const rest = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: C.datasetVersionId } },
    d,
  );
  assert.equal(rest.code, "INELIGIBLE_SUBJECT");

  const c = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: A.datasetVersionId } },
    d,
  );
  const foreign = await patchRequest(
    c.request.requestId,
    {
      actorId: "U-02",
      expectedRevision: 1,
      changes: { intendedUse: "x" },
    },
    d,
  );
  assert.equal(foreign.code, "FORBIDDEN");
});

test("F — SUBMITTED immutable; CAS conflict", async () => {
  const d = deps();
  const c = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: A.datasetVersionId } },
    d,
  );
  const p = await patchRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: 1,
      changes: { ...full, inspectionId: A.inspectionId },
    },
    d,
  );
  const s = await submitRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: p.request.revision,
    },
    d,
  );
  assert.equal(s.ok, true);
  const again = await patchRequest(
    c.request.requestId,
    {
      actorId: "U-01",
      expectedRevision: s.request.revision,
      changes: { intendedUse: "nope" },
    },
    d,
  );
  assert.equal(again.code, "INVALID_STATE");

  const c2 = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: A.datasetVersionId } },
    d,
  );
  const [a, b] = await Promise.all([
    patchRequest(
      c2.request.requestId,
      {
        actorId: "U-01",
        expectedRevision: 1,
        changes: { intendedUse: "one" },
      },
      d,
    ),
    patchRequest(
      c2.request.requestId,
      {
        actorId: "U-01",
        expectedRevision: 1,
        changes: { intendedUse: "two" },
      },
      d,
    ),
  ]);
  const codes = [a.ok ? "OK" : a.code, b.ok ? "OK" : b.code].sort();
  assert.ok(codes.includes("OK"));
  assert.ok(codes.includes("REVISION_CONFLICT") || codes.filter((x) => x === "OK").length === 1);
});
