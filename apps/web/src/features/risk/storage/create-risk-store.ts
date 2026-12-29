import type { Answers, QuestionId, RiskAssessment, RiskResult, RiskSubject } from "../contract.ts";

const MAX_ASSESSMENTS = 200;

const ALL_QUESTION_IDS: readonly QuestionId[] = [
  "PROHIBITED_SIGNAL",
  "HIGH_RISK_CONTEXT",
  "SAFETY_COMPONENT",
  "MATERIAL_IMPACT",
  "REPRESENTATIVENESS",
  "BIAS_REVIEW",
  "DOCUMENTATION",
  "HUMAN_OVERSIGHT",
  "LEGAL_BASIS",
  "MINIMISATION",
];

export type RiskStoreOptions = {
  nextId: () => string;
  now: () => string;
  maxAssessments?: number;
};

export type RiskStore = {
  save(
    assessment: Omit<RiskAssessment, "assessmentId" | "createdAt">,
  ): { ok: true; assessment: RiskAssessment } | { ok: false; code: "CAPACITY" | "ID_COLLISION" };
  get(assessmentId: string): RiskAssessment | null;
  list(datasetVersionId?: string): RiskAssessment[];
};

const copySubject = (s: RiskSubject): RiskSubject => ({
  datasetId: s.datasetId,
  datasetVersionId: s.datasetVersionId,
  version: s.version,
  name: s.name,
  inspectionId: s.inspectionId,
  personalDataStatus: s.personalDataStatus,
  source: s.source,
});

const copyAnswers = (a: Answers): Answers => {
  const out = {} as Answers;
  for (const id of ALL_QUESTION_IDS) {
    out[id] = a[id];
  }
  return out;
};

const copyResult = (r: RiskResult): RiskResult => ({
  level: r.level,
  reasonCodes: [...r.reasonCodes],
  findings: r.findings.map((f) => ({
    questionId: f.questionId,
    status: f.status,
    message: f.message,
  })),
  readiness: r.readiness,
  requiresDpoReview: r.requiresDpoReview,
  humanReviewRequired: true,
});

const copyAssessment = (a: RiskAssessment): RiskAssessment => ({
  assessmentId: a.assessmentId,
  createdAt: a.createdAt,
  questionnaireVersion: "1.0",
  subject: copySubject(a.subject),
  intendedUse: a.intendedUse,
  assessedBy: a.assessedBy,
  answers: copyAnswers(a.answers),
  result: copyResult(a.result),
  ...(a.evidence ? { evidence: structuredClone(a.evidence) } : {}),
});

export function createRiskStore({
  nextId,
  now,
  maxAssessments = MAX_ASSESSMENTS,
}: RiskStoreOptions): RiskStore {
  const byId = new Map<string, RiskAssessment>();
  const order: string[] = [];

  return {
    save(draft) {
      if (byId.size >= maxAssessments) {
        return { ok: false, code: "CAPACITY" };
      }
      const assessmentId = nextId();
      if (byId.has(assessmentId)) {
        return { ok: false, code: "ID_COLLISION" };
      }
      const assessment: RiskAssessment = copyAssessment({
        assessmentId,
        createdAt: now(),
        questionnaireVersion: "1.0",
        subject: draft.subject,
        intendedUse: draft.intendedUse,
        assessedBy: draft.assessedBy,
        answers: draft.answers,
        result: draft.result,
        evidence: draft.evidence,
      });
      byId.set(assessmentId, assessment);
      order.push(assessmentId);
      return { ok: true, assessment: copyAssessment(assessment) };
    },

    get(assessmentId) {
      const a = byId.get(assessmentId);
      return a ? copyAssessment(a) : null;
    },

    list(datasetVersionId) {
      const ids = [...order].reverse();
      const out: RiskAssessment[] = [];
      for (const id of ids) {
        const a = byId.get(id);
        if (!a) continue;
        if (datasetVersionId && a.subject.datasetVersionId !== datasetVersionId) {
          continue;
        }
        out.push(copyAssessment(a));
      }
      return out;
    },
  };
}
