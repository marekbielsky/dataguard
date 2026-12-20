import type {
  Answer,
  Answers,
  Finding,
  PersonalDataStatus,
  QuestionId,
  RiskResult,
} from "./contract";

const APPLICATION_QUESTION_IDS: readonly QuestionId[] = [
  "PROHIBITED_SIGNAL",
  "HIGH_RISK_CONTEXT",
  "SAFETY_COMPONENT",
  "MATERIAL_IMPACT",
];

const READINESS_QUESTION_IDS: readonly QuestionId[] = [
  "REPRESENTATIVENESS",
  "BIAS_REVIEW",
  "DOCUMENTATION",
  "HUMAN_OVERSIGHT",
  "LEGAL_BASIS",
  "MINIMISATION",
];

const HIGH_SIGNAL_IDS: readonly QuestionId[] = [
  "HIGH_RISK_CONTEXT",
  "SAFETY_COMPONENT",
  "MATERIAL_IMPACT",
];

const RODO_IDS: readonly QuestionId[] = ["LEGAL_BASIS", "MINIMISATION"];

function readinessMessage(id: QuestionId, status: Finding["status"]): string {
  switch (status) {
    case "DECLARED_YES":
      return `Zadeklarowano dokumentację dla ${id}. Wymaga weryfikacji człowieka.`;
    case "GAP":
      return `Brak deklaracji dokumentacji dla ${id}. Uzupełnij dokumentację przed dalszym użyciem.`;
    case "UNKNOWN":
      return `Nie ustalono dokumentacji dla ${id}. Uzupełnij lub potwierdź stan przed dalszym użyciem.`;
    case "NOT_APPLICABLE":
      return `${id}: nie dotyczy przy deklaracji braku danych osobowych (status właściciela = NO).`;
  }
}

/**
 * Czysta funkcja regułowa v1.0 — bez I/O, daty, losowości.
 * Nie jest interpretacją prawną AI Act / RODO.
 */
export function evaluateRisk(
  answers: Answers,
  personalDataStatus: PersonalDataStatus,
): RiskResult {
  const reasonCodes: string[] = [];
  let level: RiskResult["level"] = "LOW_SCREENING_RISK";

  const prohibited = answers.PROHIBITED_SIGNAL;
  const highYes = HIGH_SIGNAL_IDS.some((id) => answers[id] === "YES");
  const anyUnknownApp = APPLICATION_QUESTION_IDS.some((id) => answers[id] === "UNKNOWN");
  const allAppNo = APPLICATION_QUESTION_IDS.every((id) => answers[id] === "NO");

  if (prohibited === "YES") {
    level = "POTENTIAL_PROHIBITED";
  } else if (highYes) {
    level = "HIGH_RISK_CANDIDATE";
  } else if (anyUnknownApp) {
    level = "UNDETERMINED";
  } else if (allAppNo) {
    level = "LOW_SCREENING_RISK";
  }

  if (allAppNo && level === "LOW_SCREENING_RISK") {
    reasonCodes.push("NO_SIGNALS_DECLARED");
  } else {
    for (const id of APPLICATION_QUESTION_IDS) {
      const a: Answer = answers[id];
      if (a === "YES") reasonCodes.push(`SIGNAL_${id}`);
      else if (a === "UNKNOWN") reasonCodes.push(`UNKNOWN_${id}`);
    }
  }

  const findings: Finding[] = READINESS_QUESTION_IDS.map((id) => {
    const rodoNa = personalDataStatus === "NO" && RODO_IDS.includes(id);
    if (rodoNa) {
      return {
        questionId: id,
        status: "NOT_APPLICABLE",
        message: readinessMessage(id, "NOT_APPLICABLE"),
      };
    }
    const a = answers[id];
    const status =
      a === "YES" ? "DECLARED_YES" : a === "NO" ? "GAP" : "UNKNOWN";
    return {
      questionId: id,
      status,
      message: readinessMessage(id, status),
    };
  });

  const hasGap = findings.some((f) => f.status === "GAP" || f.status === "UNKNOWN");
  const readiness = hasGap ? "GAPS_IDENTIFIED" : "MANUAL_REVIEW_REQUIRED";
  const requiresDpoReview = personalDataStatus !== "NO";

  return {
    level,
    reasonCodes,
    findings,
    readiness,
    requiresDpoReview,
    humanReviewRequired: true,
  };
}
