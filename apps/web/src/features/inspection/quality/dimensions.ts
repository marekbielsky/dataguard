import type { Dataset, Metric, QualityReport } from "../contract.ts";

export type Dimension = Metric & {
  rule: string;
  unavailable: "MISSING_COLUMN" | "NO_VALUES" | null;
};
export type Dimensions = Record<
  "completeness" | "uniqueness" | "accuracy" | "consistency" | "timeliness",
  Dimension
>;

function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

function measured(rule: string, metric: Metric, missing = false): Dimension {
  return {
    ...metric,
    rule,
    unavailable: missing ? "MISSING_COLUMN" : metric.denominator === 0 ? "NO_VALUES" : null,
  };
}

// Profil demonstracyjny mierzy zgodność ze słownikiem, nie prawdziwość danych.
export function dimensions(
  data: Dataset,
  quality: Pick<QualityReport, "completeness" | "uniqueness">,
  asOf: Date,
): Dimensions {
  const day = date(asOf.toISOString().slice(0, 10));
  function check(rule: string, columns: string[], valid: (cells: string[]) => boolean): Dimension {
    const indexes = columns.map((name) => data.headers.indexOf(name));
    const missing = indexes.includes(-1);
    let numerator = 0,
      denominator = 0;
    if (!missing)
      for (const row of data.rows) {
        const cells = indexes.map((i) => row[i].trim());
        if (cells.some((value) => !value)) continue;
        denominator++;
        if (valid(cells)) numerator++;
      }
    return measured(
      rule,
      { numerator, denominator, ratio: denominator ? numerator / denominator : null },
      missing,
    );
  }
  return {
    completeness: measured("NON_EMPTY_CELLS", quality.completeness),
    uniqueness: measured("DISTINCT_ID", quality.uniqueness, !data.headers.includes("id")),
    accuracy: check(
      "STATUS_DICTIONARY",
      ["status"],
      ([value]) => value === "ACTIVE" || value === "INACTIVE",
    ),
    consistency: check(
      "DATE_ORDER",
      ["start_date", "end_date"],
      ([start, end]) => date(start) <= date(end),
    ),
    timeliness: check("UPDATED_30D_UTC", ["updated_at"], ([value]) => {
      const age = day - date(value);
      return age >= 0 && age <= 30 * 86400000;
    }),
  };
}
