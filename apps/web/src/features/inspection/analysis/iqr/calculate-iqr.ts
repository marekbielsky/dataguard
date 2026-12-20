// Dla Marka: apps/web/src/features/inspection/analysis/iqr/calculate-iqr.ts
// Wywołanie: calculateIqr(numbers).
// Indeksy od 0 odnoszą się do pierwotnej tablicy liczb, nie do
// posortowanej kopii ani numeracji CSV. Mapowanie na rekordy należy do integracji.

export type IqrResult =
  | { status: "TOO_FEW"; q1: null; q3: null; lower: null; upper: null; outlierIndices: number[] }
  | {
      status: "ZERO_IQR";
      q1: number;
      q3: number;
      lower: null;
      upper: null;
      outlierIndices: number[];
    }
  | {
      status: "OK";
      q1: number;
      q3: number;
      lower: number;
      upper: number;
      outlierIndices: number[];
    };

function quartile(sorted: readonly number[], p: number): number {
  const position = (sorted.length - 1) * p;
  const left = Math.floor(position);
  const fraction = position - left;

  if (fraction === 0) {
    return sorted[left];
  }

  return sorted[left] + fraction * (sorted[left + 1] - sorted[left]);
}

export function calculateIqr(values: readonly number[]): IqrResult {
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new RangeError("NON_FINITE");
    }
  }

  if (values.length < 8) {
    return {
      status: "TOO_FEW",
      q1: null,
      q3: null,
      lower: null,
      upper: null,
      outlierIndices: [],
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quartile(sorted, 0.25);
  const q3 = quartile(sorted, 0.75);
  const iqr = q3 - q1;

  if (iqr === 0) {
    return {
      status: "ZERO_IQR",
      q1,
      q3,
      lower: null,
      upper: null,
      outlierIndices: [],
    };
  }

  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const outlierIndices: number[] = [];

  values.forEach((value, index) => {
    if (value < lower || value > upper) {
      outlierIndices.push(index);
    }
  });

  return { status: "OK", q1, q3, lower, upper, outlierIndices };
}
