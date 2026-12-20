/**
 * DataGuard — Sprint 3, PR #12
 * Wnioski o wykorzystanie danych (T01–T03).
 */

export type RequestStatus = "DRAFT" | "SUBMITTED";

export type PersonalDataStatus = "YES" | "NO" | "UNDETERMINED";
export type Visibility = "CATALOG" | "RESTRICTED";

export type RequestSubject = {
  datasetId: string;
  datasetVersionId: string;
  version: number;
  name: string;
  ownerId: string;
  stewardId: string;
  visibility: Visibility;
  personalDataStatus: PersonalDataStatus;
  inspectionId: string | null;
  source: "DEMO" | "CATALOG";
};

export type RequestFields = {
  datasetVersionId: string;
  intendedUse: string;
  usageScope: string;
  justification: string;
  riskNotes: string;
  inspectionId: string | null;
  assessmentId: string | null;
};

export type ReviewRole = "DATA_STEWARD" | "COMPLIANCE_OFFICER" | "DPO";

export type RequestRiskEvidence = {
  assessmentId: string;
  datasetId: string;
  datasetVersionId: string;
  inspectionId: string;
  intendedUse: string;
  personalDataStatus: PersonalDataStatus;
  source: RequestSubject["source"];
  level:
    | "POTENTIAL_PROHIBITED"
    | "HIGH_RISK_CANDIDATE"
    | "UNDETERMINED"
    | "LOW_SCREENING_RISK";
  readiness: "GAPS_IDENTIFIED" | "MANUAL_REVIEW_REQUIRED";
  humanReviewRequired: true;
};

export type RequestEventAction = "CREATED" | "UPDATED" | "SUBMITTED";

export type RequestEvent = {
  eventId: string;
  requestId: string;
  actorId: string;
  actorRole: "APPLICANT";
  occurredAt: string;
  action: RequestEventAction;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus;
  previousDatasetVersionId: string | null;
  datasetVersionId: string;
  datasetId: string;
  previousDatasetId: string | null;
  changedFields: (keyof RequestFields)[];
  revision: number;
  message: string;
};

export type UsageRequest = {
  requestId: string;
  applicantId: string;
  status: RequestStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  fields: RequestFields;
  subject: RequestSubject;
  riskEvidence: RequestRiskEvidence | null;
  submission: null | {
    submittedAt: string;
    subject: RequestSubject;
    fields: RequestFields;
    riskEvidence: RequestRiskEvidence | null;
    expectedReviewRoles: ReviewRole[];
  };
  history: RequestEvent[];
};

export type RequestPorts = {
  resolveSubject: (datasetVersionId: string) => Promise<RequestSubject | null>;
  listSubjects: () => Promise<RequestSubject[]>;
  hasInspection: (inspectionId: string) => Promise<boolean>;
  resolveRisk: (assessmentId: string) => Promise<RequestRiskEvidence | null>;
};

export type ResolveActor = (actorId: string) => Promise<{ actorId: string } | null>;

export type RequestErrorCode =
  | "INVALID_INPUT"
  | "INPUT_TOO_LARGE"
  | "INVALID_ACTOR"
  | "FORBIDDEN"
  | "INELIGIBLE_SUBJECT"
  | "NOT_FOUND"
  | "REVISION_CONFLICT"
  | "INVALID_STATE"
  | "NO_CHANGES"
  | "REPORT_REQUIRED"
  | "REPORT_MISMATCH"
  | "REPORT_UNAVAILABLE"
  | "RISK_MISMATCH"
  | "RISK_UNAVAILABLE"
  | "INCOMPLETE_REQUEST"
  | "ID_COLLISION"
  | "CAPACITY"
  | "SUBJECT_MISMATCH"
  | "INTERNAL_ERROR";

export type RequestError = {
  ok: false;
  code: RequestErrorCode;
  field?: string;
};

export type RequestResponse = { ok: true; request: UsageRequest } | RequestError;
export type RequestListResponse = { ok: true; requests: UsageRequest[] } | RequestError;
export type RequestSubjectsResponse = { ok: true; subjects: RequestSubject[] } | RequestError;

export const MAX_REQUESTS = 200;
export const MAX_EVENTS = 100;
export const MAX_BODY_BYTES = 32 * 1024;
export const LIMITS = {
  intendedUse: 1000,
  text: 2000,
  actor: 120,
} as const;

export const FIELD_KEYS: readonly (keyof RequestFields)[] = [
  "datasetVersionId",
  "intendedUse",
  "usageScope",
  "justification",
  "riskNotes",
  "inspectionId",
  "assessmentId",
] as const;
