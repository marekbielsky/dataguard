/**
 * Integracja S3 — rzeczywiste magazyny + adaptery produkcyjne (bez DEMO ports).
 * CatalogVersion → Inspection → RiskAssessment → UsageRequest → Submission → History
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { resetDataguardStores } from "../test-utils/reset-stores.ts";
import { registerDataset } from "../catalog/server/register-dataset.ts";
import { getInspectionStore } from "../inspection/server/inspection-store.ts";
import { getCatalogStore } from "../catalog/server/catalog-store.ts";
import { createAssessment } from "../risk/server/create-assessment.ts";
import {
  resolveCatalogRiskSubject,
  listCatalogRiskSubjects,
} from "../risk/server/catalog-adapters.ts";
import { getRiskStore } from "../risk/server/risk-store.ts";
import { createLivePorts, resolveDemoActor } from "../requests/server/live-ports.ts";
import { createRequest, patchRequest, submitRequest } from "../requests/server/service.ts";
import { getRequestStore } from "../requests/server/request-store.ts";
import { ALL_QUESTION_IDS } from "../risk/questions.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
const fixturePath = path.join(root, "tests/fixtures/sprint3.csv");
const CSV = readFileSync(fixturePath);

function answers(over = {}) {
  const a = {};
  for (const id of ALL_QUESTION_IDS) a[id] = "NO";
  for (const id of ["REPRESENTATIVENESS", "BIAS_REVIEW", "DOCUMENTATION", "HUMAN_OVERSIGHT"]) {
    a[id] = "YES";
  }
  a.LEGAL_BASIS = "UNKNOWN";
  a.MINIMISATION = "UNKNOWN";
  return { ...a, ...over };
}

function formRegister() {
  const form = new FormData();
  form.set("name", "Fixture Sprint3 Integration");
  form.set("declaredOrigin", "tests/fixtures/sprint3.csv");
  form.set("processingDescription", "Oracle CSV S3");
  form.set("ownerId", "U-02");
  form.set("stewardId", "U-03");
  form.set("visibility", "CATALOG");
  form.set("personalDataStatus", "UNDETERMINED");
  form.set("file", new File([CSV], "sprint3.csv", { type: "text/csv" }));
  return form;
}

test("INTEGRATION S3: pełny flow magazynów + oracle fixture", async () => {
  resetDataguardStores(100);
  const reg = await registerDataset(formRegister());
  assert.equal(reg.ok, true, JSON.stringify(reg));
  assert.equal(reg.version.visibility, "CATALOG");
  assert.equal(reg.version.rowCount, 12);
  assert.equal(reg.version.columnCount, 7);
  assert.ok(reg.version.inspectionId);
  assert.ok(reg.version.datasetVersionId);

  const inspection = getInspectionStore().get(reg.version.inspectionId);
  assert.ok(inspection);
  assert.equal(inspection.report.rowCount, 12);
  assert.ok(inspection.report.analysis);
  const { profiles, contacts, iqr, similarity } = inspection.report.analysis;
  assert.ok(profiles.length >= 5);
  assert.ok(Array.isArray(similarity));
  const amountIqr = iqr.find((c) => c.column === "amount");
  assert.ok(amountIqr, "amount IQR required");

  // --- CSV oracle (fixture sprint3.csv) ---
  assert.equal(inspection.report.rowCount, 12);
  assert.equal(inspection.report.completeness.numerator, 82); // 12*7 - 2 blanks (email row4, region row8)
  assert.equal(inspection.report.completeness.denominator, 84);
  assert.equal(inspection.report.uniqueness.numerator, 11); // ids 1..11 then duplicate 11
  assert.equal(inspection.report.uniqueness.denominator, 12);
  const email = contacts.find((c) => c.column === "email");
  assert.ok(email);
  assert.equal(email.label, "EMAIL");
  assert.equal(email.total, 11); // non-empty emails
  assert.equal(email.matched, 10); // invalid-email fails
  const phone = contacts.find((c) => c.column === "phone");
  assert.ok(phone);
  assert.equal(phone.label, "PHONE");
  assert.equal(phone.matched, 12);
  assert.equal(phone.total, 12);
  const amountProf = profiles.find((p) => p.column === "amount");
  assert.ok(amountProf);
  assert.equal(amountProf.format, "NUMBER");
  assert.ok(
    amountIqr.outlierRecords.includes(13),
    `expected record 13 outlier, got ${amountIqr.outlierRecords}`,
  );
  const customerProf = profiles.find((p) => p.column === "customer");
  assert.ok(customerProf);
  assert.equal(customerProf.format, "TEXT");
  // no raw PII in stored analysis JSON
  const dump = JSON.stringify(inspection);
  assert.ok(!dump.includes("atlas1@example.org"));
  assert.ok(!dump.includes("+12025550101"));

  const subjects = listCatalogRiskSubjects();
  assert.ok(subjects.some((s) => s.datasetVersionId === reg.version.datasetVersionId));
  assert.ok(subjects.every((s) => s.source === "CATALOG"));

  const riskRes = await createAssessment(
    {
      datasetVersionId: reg.version.datasetVersionId,
      intendedUse: "Prognoza obciążenia E2E",
      assessedBy: "U-01",
      answers: answers(),
    },
    { store: getRiskStore(), resolveSubject: resolveCatalogRiskSubject },
  );
  assert.equal(riskRes.ok, true, JSON.stringify(riskRes));
  assert.equal(riskRes.assessment.subject.source, "CATALOG");
  assert.equal(riskRes.assessment.result.humanReviewRequired, true);
  const assessmentId = riskRes.assessment.assessmentId;

  const deps = {
    store: getRequestStore(),
    ports: createLivePorts(),
    resolveActor: resolveDemoActor,
    nextId: () => {
      // use store clocks already; need unique event ids
      return `evt-${Math.random().toString(16).slice(2)}`;
    },
    now: () => new Date().toISOString(),
  };

  const created = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: reg.version.datasetVersionId } },
    deps,
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  assert.equal(created.request.status, "DRAFT");
  const requestId = created.request.requestId;

  const p1 = await patchRequest(
    requestId,
    {
      actorId: "U-01",
      expectedRevision: created.request.revision,
      changes: {
        intendedUse: "Prognoza obciążenia E2E",
        usageScope: "Zespół demo; agregaty; 30 dni",
        justification: "Integracja S3",
        riskNotes: "Syntetyczne dane",
        inspectionId: reg.version.inspectionId,
      },
    },
    deps,
  );
  assert.equal(p1.ok, true, JSON.stringify(p1));

  const p2 = await patchRequest(
    requestId,
    {
      actorId: "U-01",
      expectedRevision: p1.request.revision,
      changes: { assessmentId },
    },
    deps,
  );
  assert.equal(p2.ok, true, JSON.stringify(p2));
  assert.ok(p2.request.riskEvidence);
  assert.equal(p2.request.riskEvidence.assessmentId, assessmentId);

  const submitted = await submitRequest(
    requestId,
    { actorId: "U-01", expectedRevision: p2.request.revision },
    deps,
  );
  assert.equal(submitted.ok, true, JSON.stringify(submitted));
  assert.equal(submitted.request.status, "SUBMITTED");
  assert.ok(submitted.request.submission);
  assert.ok(submitted.request.submission.expectedReviewRoles.includes("DPO"));
  assert.ok(submitted.request.history.length >= 4);
  assert.equal(submitted.request.history.at(-1).action, "SUBMITTED");
  assert.equal(submitted.request.submission.fields.inspectionId, reg.version.inspectionId);

  // reload from store
  const again = getRequestStore().get(requestId);
  assert.equal(again.status, "SUBMITTED");
  assert.equal(again.submission.fields.intendedUse, "Prognoza obciążenia E2E");
  assert.equal(
    getCatalogStore().getVersion(reg.version.datasetVersionId).inspectionId,
    reg.version.inspectionId,
  );
});

test("INTEGRATION S3: negatyw — RESTRICTED nie nadaje się na wniosek U-01", async () => {
  resetDataguardStores(200);
  const form = formRegister();
  form.set("visibility", "RESTRICTED");
  const reg = await registerDataset(form);
  assert.equal(reg.ok, true);
  const deps = {
    store: getRequestStore(),
    ports: createLivePorts(),
    resolveActor: resolveDemoActor,
    nextId: () => `n-${Math.random().toString(16).slice(2)}`,
    now: () => new Date().toISOString(),
  };
  const created = await createRequest(
    { actorId: "U-01", fields: { datasetVersionId: reg.version.datasetVersionId } },
    deps,
  );
  assert.equal(created.ok, false);
  assert.equal(created.code, "INELIGIBLE_SUBJECT");
});
