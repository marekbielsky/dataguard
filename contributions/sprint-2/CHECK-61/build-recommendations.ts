/**
 * CHECK-61 — Generować regułowe zalecenia dla wykrytych problemów (Sprint 2, DataGuard).
 * Autor: Kacper Popławski
 *
 * Samodzielny moduł: TypeScript strict, bez pakietów i importów.
 * Reguły są deterministyczne: brak modelu AI, sieci, losowości, I/O i edycji danych.
 * Dla każdego problemu (QualityIssue) zwraca dokładnie jedno zalecenie (Recommendation)
 * z tym samym code i column, kopią records i stałym tekstem action. Kolejność jest zachowana.
 *
 * Notatka integracyjna (dla Damiana, CHECK-57):
 * - docelowa ścieżka: apps/web/src/features/inspection/recommendations/build-recommendations.ts,
 * - wywołanie: buildRecommendations(report.issues) po ocenie jakości (CHECK-60),
 * - wynik trafia do InspectionDraft.recommendations,
 * - klasyfikacja i walidacja źródeł są poza modułem; brak dekoratorów i providerów.
 */

export type IssueCode = 'MISSING_VALUE' | 'DUPLICATE_KEY' | 'MISSING_KEY_COLUMN';

export type QualityIssue = { code: IssueCode; column: string; records: number[] };

export type Recommendation = { code: IssueCode; column: string; records: number[]; action: string };

/** Wyczerpujące mapowanie kod problemu -> tekst zalecenia (zwykły tekst, bez HTML). */
const ACTIONS: { readonly [K in IssueCode]: string } = {
  MISSING_VALUE: 'Sprawdź brakujące wartości w źródle.',
  DUPLICATE_KEY: 'Porównaj rekordy z tym samym kluczem przed scaleniem.',
  MISSING_KEY_COLUMN: 'Dodaj kolumnę klucza lub wybierz właściwy schemat.',
};

export function buildRecommendations(issues: readonly QualityIssue[]): Recommendation[] {
  return issues.map(
    (issue): Recommendation => ({
      code: issue.code,
      column: issue.column,
      records: [...issue.records],
      action: ACTIONS[issue.code],
    }),
  );
}
