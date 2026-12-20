/**
 * DataGuard — Sprint 2
 * CHECK-60: ocena jakości (kompletność, unikalność klucza).
 * Zintegrowane w CHECK-57; typy pochodzą z ../contract.
 */
import type { Dataset, Metric, QualityIssue, QualityReport } from "../contract.ts";

export type { Dataset, Metric, QualityIssue, QualityReport };

function metric(numerator: number, denominator: number): Metric {
  return { numerator, denominator, ratio: denominator === 0 ? null : numerator / denominator };
}

export function assessQuality(dataset: Dataset, keyColumn: string): QualityReport {
  const { headers, rows } = dataset;
  const issues: QualityIssue[] = [];
  let nonEmptyCells = 0;

  headers.forEach((column, columnIndex) => {
    const records: number[] = [];
    rows.forEach((row, rowIndex) => {
      if (row[columnIndex].trim() === "") {
        records.push(rowIndex + 2);
      } else {
        nonEmptyCells++;
      }
    });
    if (records.length > 0) {
      issues.push({ code: "MISSING_VALUE", column, records });
    }
  });

  const keyIndex = headers.indexOf(keyColumn);
  let uniqueness = metric(0, 0);
  if (keyIndex === -1) {
    issues.push({ code: "MISSING_KEY_COLUMN", column: keyColumn, records: [] });
  } else {
    const groups = new Map<string, number[]>();
    let nonEmptyKeys = 0;
    rows.forEach((row, rowIndex) => {
      const key = row[keyIndex].trim();
      if (key === "") return;
      nonEmptyKeys++;
      const records = groups.get(key);
      if (records) records.push(rowIndex + 2);
      else groups.set(key, [rowIndex + 2]);
    });
    uniqueness = metric(groups.size, nonEmptyKeys);
    for (const records of groups.values()) {
      if (records.length > 1) {
        issues.push({ code: "DUPLICATE_KEY", column: keyColumn, records });
      }
    }
  }

  return {
    rowCount: rows.length,
    completeness: metric(nonEmptyCells, rows.length * headers.length),
    uniqueness,
    issues,
  };
}
