import type {
  CreateRiskAssessmentInput,
  ResolveRiskSubject,
  RiskAssessmentResponse,
  RiskError,
} from "../contract";
import { QUESTIONNAIRE_VERSION } from "../contract";
import { evaluateRisk } from "../evaluate-risk";
import { validateCreateInput } from "../validation";
import type { RiskStore } from "../storage/create-risk-store";

export type CreateAssessmentDeps = {
  store: RiskStore;
  resolveSubject: ResolveRiskSubject;
};

export async function createAssessment(
  raw: unknown,
  deps: CreateAssessmentDeps,
): Promise<RiskAssessmentResponse> {
  const input = validateCreateInput(raw);
  if ("ok" in input && input.ok === false) return input;
  const validated = input as CreateRiskAssessmentInput;

  const subject = await deps.resolveSubject(validated.datasetVersionId);
  if (!subject) {
    return { ok: false, code: "NOT_FOUND", field: "datasetVersionId" };
  }
  if (subject.datasetVersionId !== validated.datasetVersionId) {
    const err: RiskError = { ok: false, code: "SUBJECT_MISMATCH" };
    return err;
  }

  const result = evaluateRisk(validated.answers, subject.personalDataStatus);

  const saved = deps.store.save({
    questionnaireVersion: QUESTIONNAIRE_VERSION,
    subject,
    intendedUse: validated.intendedUse,
    assessedBy: validated.assessedBy,
    answers: validated.answers,
    result,
  });

  if (!saved.ok) {
    return { ok: false, code: saved.code };
  }
  return { ok: true, assessment: saved.assessment };
}
