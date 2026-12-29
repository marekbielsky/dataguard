import type { RiskResult } from "../../risk/contract.ts";

export const prompts = {
  REPRESENTATIVENESS: "Opisz populację docelową i sposób doboru próby.",
  BIAS_REVIEW: "Podaj wynik przeglądu różnic między grupami.",
  DOCUMENTATION: "Wskaż dokumentację pochodzenia i ograniczeń.",
  HUMAN_OVERSIGHT: "Opisz nadzór człowieka i sposób interwencji.",
  LEGAL_BASIS: "Uzasadnij podstawę przetwarzania.",
  MINIMISATION: "Wyjaśnij, dlaczego potrzebne są te kolumny.",
};
export type EvidenceCode = keyof typeof prompts;
export const evidenceCodes = Object.keys(prompts) as EvidenceCode[];
export type EvidenceNotes = Partial<Record<EvidenceCode, string>>;
export type EvidencePoint = {
  code: EvidenceCode;
  status: "MISSING" | "GAP" | "DOCUMENTED" | "NOT_APPLICABLE";
  reason: string;
  required: boolean;
};
type Input = {
  datasetVersionId: string;
  intendedUse: string;
  screening: RiskResult;
  notes?: EvidenceNotes;
};

export function assessEvidence({ datasetVersionId, intendedUse, screening, notes = {} }: Input) {
  const elevated = screening.level !== "LOW_SCREENING_RISK";
  const points = evidenceCodes.map((code): EvidencePoint => {
    const finding = screening.findings.find((f) => f.questionId === code);
    const note = notes[code]?.trim();
    if (
      finding?.status === "NOT_APPLICABLE" &&
      (code === "LEGAL_BASIS" || code === "MINIMISATION")
    ) {
      return { code, status: "NOT_APPLICABLE", reason: note || finding.message, required: false };
    }
    const required = elevated || !(code === "REPRESENTATIVENESS" || code === "BIAS_REVIEW");
    if (finding?.status === "GAP")
      return { code, status: "GAP", reason: finding.message, required: true };
    if (finding?.status !== "DECLARED_YES" || !note)
      return { code, status: "MISSING", reason: prompts[code], required };
    return { code, status: "DOCUMENTED", reason: note, required };
  });
  return {
    datasetVersionId,
    intendedUse,
    points,
    escalation: screening.level === "POTENTIAL_PROHIBITED",
    humanReviewRequired: true as const,
    blockers: points
      .filter((p) => p.required && (p.status === "MISSING" || p.status === "GAP"))
      .map((p) => p.code),
  };
}
export type EvidenceAssessment = ReturnType<typeof assessEvidence>;
