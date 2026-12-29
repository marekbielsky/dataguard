import test from "node:test";
import assert from "node:assert/strict";
import { assessSignals } from "./index.ts";
const version = {
  datasetVersionId: "v1",
  headers: ["id", "email"],
  personalDataStatus: "NO",
  contacts: [],
};
const detected = { ...version, contacts: [{ column: "email", matched: 5, label: "EMAIL" }] };
const model = (category) => ({
  datasetVersionId: "v1",
  columns: [{ id: "c2", categories: [category] }],
});
test("konflikt lokalny oraz tylko z AI", () => {
  assert.equal(assessSignals(detected).requiresExplanation, true);
  assert.equal(assessSignals(version, model("PERSONAL")).requiresExplanation, true);
  assert.deepEqual(
    assessSignals(detected, model("SENSITIVE")).signals.map((s) => s.source),
    ["LOCAL", "AI"],
  );
  assert.equal(detected.personalDataStatus, "NO");
  assert.throws(
    () => assessSignals(version, { ...model("UNKNOWN"), datasetVersionId: "v2" }),
    /VERSION_MISMATCH/,
  );
});
test("niepewność nie zwalnia z kontroli IOD", () => {
  assert.equal(assessSignals(version, model("UNKNOWN")).requiresExplanation, false);
  for (const personalDataStatus of ["YES", "UNDETERMINED"]) {
    assert.equal(assessSignals({ ...version, personalDataStatus }).requiresDpo, true);
  }
});
