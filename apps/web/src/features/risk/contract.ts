/**
 * DataGuard — Sprint 3, PR #13
 * Publiczny kontrakt wstępnej oceny ryzyka zastosowania.
 */

export type Answer = "YES" | "NO" | "UNKNOWN";

export type QuestionId =
  | "PROHIBITED_SIGNAL"
  | "HIGH_RISK_CONTEXT"
  | "SAFETY_COMPONENT"
  | "MATERIAL_IMPACT"
  | "REPRESENTATIVENESS"
  | "BIAS_REVIEW"
  | "DOCUMENTATION"
  | "HUMAN_OVERSIGHT"
  | "LEGAL_BASIS"
  | "MINIMISATION";

export type Answers = Record<QuestionId, Answer>;

export type RiskLevel =
  "POTENTIAL_PROHIBITED" | "HIGH_RISK_CANDIDATE" | "UNDETERMINED" | "LOW_SCREENING_RISK";

export type CheckStatus = "DECLARED_YES" | "GAP" | "UNKNOWN" | "NOT_APPLICABLE";

export type Finding = {
  questionId: QuestionId;
  status: CheckStatus;
  message: string;
};

export type RiskResult = {
  level: RiskLevel;
  reasonCodes: string[];
  findings: Finding[];
  readiness: "GAPS_IDENTIFIED" | "MANUAL_REVIEW_REQUIRED";
  requiresDpoReview: boolean;
  humanReviewRequired: true;
};

export type PersonalDataStatus = "YES" | "NO" | "UNDETERMINED";

export type RiskSubject = {
  datasetId: string;
  datasetVersionId: string;
  version: number;
  name: string;
  inspectionId: string;
  personalDataStatus: PersonalDataStatus;
  source: "DEMO" | "CATALOG";
};

export type ResolveRiskSubject = (datasetVersionId: string) => Promise<RiskSubject | null>;

export type CreateRiskAssessmentInput = {
  notes?: import("../evidence/domain").EvidenceNotes;
  datasetVersionId: string;
  intendedUse: string;
  assessedBy: string;
  answers: Answers;
};

export type RiskAssessment = {
  evidence?: import("../evidence/domain").EvidenceAssessment;
  assessmentId: string;
  createdAt: string;
  questionnaireVersion: "1.0";
  subject: RiskSubject;
  intendedUse: string;
  assessedBy: string;
  answers: Answers;
  result: RiskResult;
};

export type RiskErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CAPACITY"
  | "ID_COLLISION"
  | "INPUT_TOO_LARGE"
  | "SUBJECT_MISMATCH";

export type RiskError = {
  ok: false;
  code: RiskErrorCode;
  field?: string;
};

export type RiskAssessmentResponse = { ok: true; assessment: RiskAssessment } | RiskError;

export type RiskListResponse = { ok: true; assessments: RiskAssessment[] } | RiskError;

export type RiskSubjectsResponse = { ok: true; subjects: RiskSubject[] } | RiskError;

export const QUESTIONNAIRE_VERSION = "1.0" as const;
export const MAX_ASSESSMENTS = 200;
export const MAX_BODY_BYTES = 16 * 1024;
export const LIMITS = {
  intendedUse: 1000,
  assessedBy: 120,
} as const;

export const ANSWER_VALUES: readonly Answer[] = ["YES", "NO", "UNKNOWN"];
