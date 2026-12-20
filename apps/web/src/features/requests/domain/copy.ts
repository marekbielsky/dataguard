import type {
  RequestEvent,
  RequestFields,
  RequestRiskEvidence,
  RequestSubject,
  ReviewRole,
  UsageRequest,
} from "../contract.ts";

export function copySubject(s: RequestSubject): RequestSubject {
  return { ...s };
}

export function copyFields(f: RequestFields): RequestFields {
  return {
    datasetVersionId: f.datasetVersionId,
    intendedUse: f.intendedUse,
    usageScope: f.usageScope,
    justification: f.justification,
    riskNotes: f.riskNotes,
    inspectionId: f.inspectionId,
    assessmentId: f.assessmentId,
  };
}

export function copyRisk(r: RequestRiskEvidence | null): RequestRiskEvidence | null {
  if (!r) return null;
  return { ...r, humanReviewRequired: true };
}

export function copyEvent(e: RequestEvent): RequestEvent {
  return {
    ...e,
    changedFields: [...e.changedFields],
  };
}

export function copyRequest(r: UsageRequest): UsageRequest {
  return {
    requestId: r.requestId,
    applicantId: r.applicantId,
    status: r.status,
    revision: r.revision,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    fields: copyFields(r.fields),
    subject: copySubject(r.subject),
    riskEvidence: copyRisk(r.riskEvidence),
    submission: r.submission
      ? {
          submittedAt: r.submission.submittedAt,
          subject: copySubject(r.submission.subject),
          fields: copyFields(r.submission.fields),
          riskEvidence: copyRisk(r.submission.riskEvidence),
          expectedReviewRoles: [...r.submission.expectedReviewRoles] as ReviewRole[],
        }
      : null,
    history: r.history.map(copyEvent),
  };
}

export function emptyFields(datasetVersionId: string): RequestFields {
  return {
    datasetVersionId,
    intendedUse: "",
    usageScope: "",
    justification: "",
    riskNotes: "",
    inspectionId: null,
    assessmentId: null,
  };
}

export function expectedReviewRoles(
  personalDataStatus: RequestSubject["personalDataStatus"],
): ReviewRole[] {
  const roles: ReviewRole[] = ["DATA_STEWARD", "COMPLIANCE_OFFICER"];
  if (personalDataStatus === "YES" || personalDataStatus === "UNDETERMINED") {
    roles.push("DPO");
  }
  return roles;
}
