import test from "node:test";
import assert from "node:assert/strict";
import { createReviews } from "../server/service.ts";
import { approvalChecks } from "./index.ts";
function fixture(personalDataStatus = "NO") {
  const version = {
    datasetId: "d",
    datasetVersionId: "v",
    version: 2,
    ownerId: "U-02",
    stewardId: "U-03",
    inspectionId: "i",
    personalDataStatus,
    contacts: [],
    headers: ["email"],
  };
  const fields = {
    datasetVersionId: "v",
    inspectionId: "i",
    assessmentId: "a",
    intendedUse: "demo",
  };
  const risk = {
    assessmentId: "a",
    subject: { ...version },
    intendedUse: "demo",
    result: { level: "LOW_SCREENING_RISK" },
    evidence: { datasetVersionId: "v", intendedUse: "demo", blockers: [], escalation: false },
  };
  const request = {
    requestId: "r",
    applicantId: "U-01",
    status: "SUBMITTED",
    submission: {
      subject: { ...version },
      fields,
      riskEvidence: { ...version, ...fields, level: risk.result.level },
    },
  };
  const ports = {
    version: () => version,
    inspection: () => ({ id: "i" }),
    risk: () => risk,
    analysis: () => ({ status: "DISABLED", datasetVersionId: "v" }),
  };
  return { ports, risk, version, service: createReviews(() => request, approvalChecks(ports)) };
}
const decide = (service, revision = 0, action = "APPROVE") =>
  service.decide("r", {
    actorId: "U-0" + (revision + 2),
    expectedRevision: revision,
    action,
    reason: "demo",
  });
for (const declaration of ["NO", "YES", "UNDETERMINED"])
  test("zgody bez AI " + declaration, () => {
    const { service } = fixture(declaration);
    const count = declaration === "NO" ? 3 : 4;
    for (let i = 0; i < count; i++)
      assert.equal(decide(service, i).state.status, i === count - 1 ? "APPROVED" : "PENDING");
    assert.equal(decide(service, count).ok, false);
  });
test("kontrola wykonywana ponownie przed każdą decyzją", () => {
  const { service, ports, risk, version } = fixture();
  assert.equal(decide(service).ok, true);
  version.contacts = [{ column: "email", matched: 5, label: "EMAIL" }];
  assert.deepEqual(decide(service, 1).blockers, ["NEW_VERSION_REQUIRED"]);
  version.contacts = [];
  risk.subject.datasetVersionId = "other";
  assert.deepEqual(decide(service, 1).blockers, ["ASSESSMENT_MISMATCH"]);
  risk.subject.datasetVersionId = "v";
  ports.analysis = () => ({ datasetVersionId: "v", status: "PROCESSING" });
  ports.inspection = () => null;
  risk.evidence.blockers = ["DOCUMENTATION"];
  assert.deepEqual(decide(service, 1).blockers, [
    "REPORT_MISSING",
    "AI_PROCESSING",
    "EVIDENCE_REQUIRED",
  ]);
  assert.equal(decide(service, 1, "REJECT").state.status, "REJECTED");
});
