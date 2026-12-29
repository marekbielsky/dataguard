import type {
  CreateRiskAssessmentInput,
  ResolveRiskSubject,
  RiskAssessmentResponse,
  RiskError,
} from "../contract.ts";
import { QUESTIONNAIRE_VERSION } from "../contract.ts";
import { assessEvidence } from "../../evidence/domain/index.ts";
import { evaluateRisk } from "../evaluate-risk.ts";
import { validateCreateInput } from "../validation.ts";
import type { RiskStore } from "../storage/create-risk-store.ts";
import { getInspectionStore } from "../../inspection/server/inspection-store.ts";

export type CreateAssessmentDeps = {
  store: RiskStore;
  resolveSubject: ResolveRiskSubject;
  /** Opcjonalnie: testy mogą wstrzyknąć magazyn inspekcji. */
  hasInspection?: (inspectionId: string) => boolean;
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

  // F07: raport inspekcji musi nadal istnieć w magazynie (FIFO może usunąć starsze)
  const hasInspection =
    deps.hasInspection ?? ((id: string) => getInspectionStore().get(id) !== null);
  if (!subject.inspectionId || !hasInspection(subject.inspectionId)) {
    return { ok: false, code: "NOT_FOUND", field: "inspectionId" };
  }

  const result = evaluateRisk(validated.answers, subject.personalDataStatus);

  const saved = deps.store.save({
    questionnaireVersion: QUESTIONNAIRE_VERSION,
    subject,
    intendedUse: validated.intendedUse,
    assessedBy: validated.assessedBy,
    answers: validated.answers,
    result,
    evidence: assessEvidence({
      datasetVersionId: subject.datasetVersionId,
      intendedUse: validated.intendedUse,
      screening: result,
      notes: validated.notes,
    }),
  });

  if (!saved.ok) {
    return { ok: false, code: saved.code };
  }
  return { ok: true, assessment: saved.assessment };
}
