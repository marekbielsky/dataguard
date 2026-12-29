import type { ReviewView } from "../../server/service.ts";
export const messages: Record<string, string> = {
  DRAFT: "Złóż wniosek, aby rozpocząć rozpatrywanie.",
  VERSION_MISMATCH: "Wersja danych nie zgadza się z wnioskiem.",
  REPORT_MISSING: "Brak raportu jakości.",
  AI_PROCESSING: "Trwa analiza AI.",
  NEW_VERSION_REQUIRED: "Wyjaśnij rozbieżności w nowej wersji.",
  ASSESSMENT_REQUIRED: "Brak oceny ryzyka.",
  ASSESSMENT_MISMATCH: "Ocena nie odpowiada wnioskowi.",
  EVIDENCE_REQUIRED: "Uzupełnij dowody oceny.",
  FORBIDDEN: "Brak dostępu.",
  NOT_FOUND: "Nie znaleziono wniosku.",
};
export function options(view: ReviewView) {
  return view.state.status === "PENDING"
    ? view.actions.filter((a) => a === "REJECT" || !view.blockers.length)
    : [];
}
