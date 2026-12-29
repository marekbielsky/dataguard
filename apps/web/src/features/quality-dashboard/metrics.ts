import type { QualityReport } from "../inspection/contract.ts";
import type { Dimensions, Dimension } from "../inspection/quality/dimensions.ts";
export const labels = {
  completeness: "Kompletność",
  uniqueness: "Unikalność",
  accuracy: "Poprawność",
  consistency: "Spójność",
  timeliness: "Aktualność",
};
export type Key = keyof Dimensions;
const rules: Record<string, string> = {
  NON_EMPTY_CELLS: "Udział wypełnionych komórek.",
  DISTINCT_ID: "Udział różnych wartości wśród niepustych ID.",
  STATUS_DICTIONARY:
    "Status ACTIVE lub INACTIVE. Kontrola słownika nie potwierdza prawdziwości danych.",
  DATE_ORDER: "Data początkowa nie późniejsza niż końcowa.",
  UPDATED_30D_UTC: "Aktualizacja od 0 do 30 dni przed oceną w UTC.",
};
function metric(report: QualityReport | null, key: Key): Dimension | null {
  if (!report) return null;
  if (report.dimensions) return report.dimensions[key];
  if (key !== "completeness" && key !== "uniqueness") return null;
  const value = report[key];
  return {
    ...value,
    rule: key === "completeness" ? "NON_EMPTY_CELLS" : "DISTINCT_ID",
    unavailable: value.ratio === null ? "NO_VALUES" : null,
  };
}
export function dashboard(current: QualityReport | null, previous: QualityReport | null) {
  return (Object.keys(labels) as Key[]).map((key) => {
    const value = metric(current, key);
    const old = metric(previous, key);
    const comparable = old?.rule === value?.rule;
    const previousRatio = comparable ? (old?.ratio ?? null) : null;
    const delta =
      value?.ratio != null && previousRatio !== null
        ? Number(((value.ratio - previousRatio) * 100).toFixed(8))
        : null;
    return {
      key,
      label: labels[key],
      value,
      rule: value ? (rules[value.rule] ?? value.rule) : null,
      previousRatio,
      delta,
      message: !current
        ? "Raport niedostępny w pamięci"
        : !value
          ? "Starszy raport bez tej metryki"
          : value.ratio === null
            ? value.unavailable === "MISSING_COLUMN"
              ? "Brak kolumny"
              : "Brak pomiaru"
            : old && !comparable
              ? "Inna reguła pomiaru"
              : delta === null
                ? "Brak poprzedniego pomiaru"
                : delta === 0
                  ? "Bez zmian"
                  : (delta > 0 ? "Wzrost o " : "Spadek o ") +
                    Math.abs(delta).toLocaleString("pl-PL", { maximumFractionDigits: 4 }) +
                    " p.p.",
    };
  });
}
export type Dashboard = ReturnType<typeof dashboard>;
