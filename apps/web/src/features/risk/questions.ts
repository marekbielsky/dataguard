import type { QuestionId } from "./contract";

export type QuestionDef = {
  id: QuestionId;
  block: "application" | "readiness";
  labelPl: string;
};

/** Kolejność pytań v1.0 — wspólna dla evaluatora i UI. */
export const QUESTIONS: readonly QuestionDef[] = [
  {
    id: "PROHIBITED_SIGNAL",
    block: "application",
    labelPl:
      "Czy istnieje podejrzenie praktyki wymagającej weryfikacji pod kątem zakazów AI Act?",
  },
  {
    id: "HIGH_RISK_CONTEXT",
    block: "application",
    labelPl:
      "Czy planowane zastosowanie może należeć do obszaru wysokiego ryzyka (np. rekrutacja, edukacja, dostęp do usług istotnych)?",
  },
  {
    id: "SAFETY_COMPONENT",
    block: "application",
    labelPl:
      "Czy system może być elementem bezpieczeństwa produktu wymagającym oceny?",
  },
  {
    id: "MATERIAL_IMPACT",
    block: "application",
    labelPl:
      "Czy wynik systemu może istotnie wpływać na decyzje wobec osób lub ich prawa?",
  },
  {
    id: "REPRESENTATIVENESS",
    block: "readiness",
    labelPl:
      "Czy udokumentowano reprezentatywność danych dla tego zastosowania?",
  },
  {
    id: "BIAS_REVIEW",
    block: "readiness",
    labelPl: "Czy udokumentowano przegląd ryzyka uprzedzeń i ograniczeń?",
  },
  {
    id: "DOCUMENTATION",
    block: "readiness",
    labelPl:
      "Czy udokumentowano pochodzenie, zakres, jakość i ograniczenia danych?",
  },
  {
    id: "HUMAN_OVERSIGHT",
    block: "readiness",
    labelPl: "Czy określono odpowiedzialność i sposób nadzoru człowieka?",
  },
  {
    id: "LEGAL_BASIS",
    block: "readiness",
    labelPl:
      "Czy udokumentowano podstawę przetwarzania danych osobowych do tego celu?",
  },
  {
    id: "MINIMISATION",
    block: "readiness",
    labelPl:
      "Czy udokumentowano minimalizację danych osobowych do tego celu?",
  },
] as const;

export const APPLICATION_QUESTION_IDS = QUESTIONS.filter((q) => q.block === "application").map(
  (q) => q.id,
);

export const READINESS_QUESTION_IDS = QUESTIONS.filter((q) => q.block === "readiness").map(
  (q) => q.id,
);

export const ALL_QUESTION_IDS: readonly QuestionId[] = QUESTIONS.map((q) => q.id);

export const RISK_LEVEL_LABELS: Record<string, string> = {
  POTENTIAL_PROHIBITED: "Potencjalnie zabronione — wymaga weryfikacji",
  HIGH_RISK_CANDIDATE: "Kandydat wysokiego ryzyka",
  UNDETERMINED: "Nieustalone — brak pełnych sygnałów",
  LOW_SCREENING_RISK: "Brak wskazanych sygnałów wysokiego ryzyka",
};
