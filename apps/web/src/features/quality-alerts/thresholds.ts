import type { Dashboard, Key } from "../quality-dashboard/metrics.ts";
export const defaults: Record<Key, number> = {
  completeness: 95,
  uniqueness: 95,
  accuracy: 90,
  consistency: 90,
  timeliness: 90,
};
const advice: Record<Key, string> = {
  completeness: "Sprawdź, czy pola wymagane są zawsze eksportowane.",
  uniqueness: "Zweryfikuj źródło identyfikatorów i sposób łączenia tabel.",
  accuracy: "Ujednolić statusy do ACTIVE lub INACTIVE.",
  consistency: "Porównaj początek i koniec okresu w systemie źródłowym.",
  timeliness: "Sprawdź datę ostatniej synchronizacji oraz strefę czasową źródła.",
};
export const storageKey = (id: string) => "dataguard:quality:v1:" + id;
export function thresholds(raw: string | null) {
  const result = { ...defaults };
  if (!raw) return result;
  try {
    const saved = JSON.parse(raw);
    for (const key of Object.keys(defaults) as Key[]) {
      const value = saved?.[key];
      if (Number.isFinite(value) && value >= 0 && value <= 100) result[key] = value;
    }
  } catch {
    return result;
  }
  return result;
}
export function alertFor(card: Dashboard[number], percent: number) {
  const limit = percent / 100;
  const current = card.value?.ratio;
  const previous = card.previousRatio;
  if (current == null) return { message: "Brak pomiaru", alert: false };
  if (current >= limit)
    return {
      message: previous !== null && previous < limit ? "Powrót do normy" : "W normie",
      alert: false,
    };
  const message =
    previous === null
      ? "Pierwszy pomiar poniżej progu"
      : previous < limit
        ? "Problem utrzymuje się"
        : "Spadek poniżej progu";
  return { message, alert: true, advice: advice[card.key] };
}
