import type { CatalogVersion } from "../../catalog/contract.ts";
import type { Analysis } from "../../classification/service/index.ts";
import type { Inspection } from "../../inspection/contract.ts";
import type { UsageRequest } from "../../requests/contract.ts";
import type { RiskAssessment } from "../../risk/contract.ts";
import { assessSignals } from "../../privacy-signals/index.ts";

type Sources = {
  version: (id: string) => CatalogVersion | null;
  inspection: (id: string) => Inspection | null;
  risk: (id: string) => RiskAssessment | null;
  analysis: (id: string) => Analysis | null;
};
export function approvalChecks(ports: Sources) {
  return (request: UsageRequest): string[] => {
    const submitted = request.submission;
    if (!submitted) return ["DRAFT"];
    const { subject, fields, riskEvidence } = submitted;
    const id = subject.datasetVersionId;
    const version = ports.version(id);
    if (
      !version ||
      version.datasetVersionId !== id ||
      fields.datasetVersionId !== id ||
      version.datasetId !== subject.datasetId ||
      version.version !== subject.version ||
      version.ownerId !== subject.ownerId ||
      version.stewardId !== subject.stewardId ||
      version.personalDataStatus !== subject.personalDataStatus
    )
      return ["VERSION_MISMATCH"];
    const blockers: string[] = [];
    if (
      !fields.inspectionId ||
      fields.inspectionId !== subject.inspectionId ||
      fields.inspectionId !== version.inspectionId ||
      ports.inspection(fields.inspectionId)?.id !== fields.inspectionId
    )
      blockers.push("REPORT_MISSING");
    const ai = ports.analysis(id);
    if (ai && ai.datasetVersionId !== id) blockers.push("VERSION_MISMATCH");
    if (ai?.status === "PROCESSING") blockers.push("AI_PROCESSING");
    const signals = assessSignals(
      version,
      ai?.status === "COMPLETED" && ai.datasetVersionId === id ? ai : undefined,
    );
    if (signals.requiresExplanation) blockers.push("NEW_VERSION_REQUIRED");
    const risk = fields.assessmentId ? ports.risk(fields.assessmentId) : null;
    if (!risk || !riskEvidence) return [...blockers, "ASSESSMENT_REQUIRED"];
    const purpose = fields.intendedUse.trim();
    if (
      !purpose ||
      risk.assessmentId !== fields.assessmentId ||
      riskEvidence.assessmentId !== risk.assessmentId ||
      [risk.subject, riskEvidence].some(
        (s) =>
          s.datasetVersionId !== id ||
          s.datasetId !== version.datasetId ||
          s.inspectionId !== version.inspectionId ||
          s.personalDataStatus !== version.personalDataStatus,
      ) ||
      risk.intendedUse.trim() !== purpose ||
      riskEvidence.intendedUse.trim() !== purpose ||
      riskEvidence.level !== risk.result.level
    )
      return [...blockers, "ASSESSMENT_MISMATCH"];
    if (risk.result.level === "POTENTIAL_PROHIBITED" || risk.result.level === "UNDETERMINED")
      blockers.push(risk.result.level);
    const proof = risk.evidence;
    if (
      !proof ||
      proof.datasetVersionId !== id ||
      proof.intendedUse.trim() !== purpose ||
      proof.blockers.length ||
      proof.escalation
    ) {
      blockers.push("EVIDENCE_REQUIRED");
    }
    return blockers;
  };
}
