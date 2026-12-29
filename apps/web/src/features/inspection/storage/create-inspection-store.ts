/**
 * CHECK-62: magazyn wyników inspekcji w pamięci procesu.
 *
 * Notatka integracyjna (CHECK-57):
 * - Zintegrowane w CHECK-57; typy z ../contract, adapter w ../server/inspection-store.ts.
 * - Adapter tworzy jedną instancję na proces, współdzieloną przez oba Route Handlers,
 *   z generatorem UUID (nextId) i czasem ISO UTC (now). POST używa save, GET używa get.
 * - Dane znikają po restarcie i nie są współdzielone między workerami.
 */

import type {
  Inspection,
  InspectionDraft,
  Metric,
  QualityAnalysis,
  QualityIssue,
  QualityReport,
} from "../contract";
import type { Profile } from "../analysis/profile";
import type { Contact } from "../analysis/contacts";
import type { Pairs } from "../analysis/similarity";
import type { IqrColumnResult } from "../contract";

export type { Inspection, InspectionDraft };
export type SaveResult = { ok: true; inspection: Inspection } | { ok: false; code: "ID_COLLISION" };
export type InspectionStore = {
  save(draft: InspectionDraft): SaveResult;
  get(id: string): Inspection | null;
};
export type StoreOptions = { nextId: () => string; now: () => string };

const MAX_INSPECTIONS = 20;

const copyMetric = ({ numerator, denominator, ratio }: Metric): Metric => ({
  numerator,
  denominator,
  ratio,
});

const copyIssue = ({ code, column, records }: QualityIssue): QualityIssue => ({
  code,
  column,
  records: [...records],
});

const copyProfile = ({ column, format, matched, total, exceptions }: Profile): Profile => ({
  column,
  format,
  matched,
  total,
  exceptions: [...exceptions],
});

const copyContact = (c: Contact): Contact => ({
  column: c.column,
  label: c.label,
  matched: c.matched,
  total: c.total,
  headerMatch: c.headerMatch,
  score: c.score,
});

const copyIqr = (r: IqrColumnResult): IqrColumnResult => ({
  column: r.column,
  status: r.status,
  q1: r.q1,
  q3: r.q3,
  lower: r.lower,
  upper: r.upper,
  outlierRecords: [...r.outlierRecords],
  sampleSize: r.sampleSize,
});

const copyPairs = (p: Pairs): Pairs => ({
  column: p.column,
  comparisons: p.comparisons,
  truncated: p.truncated,
  skippedLong: p.skippedLong,
  pairs: p.pairs.map((x) => ({ ...x })),
});

/** Głęboka kopia analysis; brak pola w starszym raporcie nie tworzy pustego profilu. */
const copyAnalysis = (analysis: QualityAnalysis | undefined): QualityAnalysis | undefined => {
  if (analysis === undefined) return undefined;
  const next: QualityAnalysis = {
    profiles: analysis.profiles.map(copyProfile),
    contacts: [],
    iqr: [],
    similarity: [],
  };
  // Zachowaj brak pól w starszych raportach (tylko profiles).
  if (Object.prototype.hasOwnProperty.call(analysis, "contacts")) {
    next.contacts = (analysis.contacts ?? []).map(copyContact);
  } else {
    delete (next as { contacts?: unknown }).contacts;
  }
  if (Object.prototype.hasOwnProperty.call(analysis, "iqr")) {
    next.iqr = (analysis.iqr ?? []).map(copyIqr);
  } else {
    delete (next as { iqr?: unknown }).iqr;
  }
  if (Object.prototype.hasOwnProperty.call(analysis, "similarity")) {
    next.similarity = (analysis.similarity ?? []).map(copyPairs);
  } else {
    delete (next as { similarity?: unknown }).similarity;
  }
  return next;
};

// Kopiowane są tylko pola z kontraktu, więc dodatkowe właściwości obiektu
// wejściowego (np. surowe wiersze CSV) nie trafiają do pamięci.
const copyInspection = (
  { filename, report, recommendations }: InspectionDraft,
  id: string,
  createdAt: string,
): Inspection => {
  const nextReport: QualityReport = {
    rowCount: report.rowCount,
    completeness: copyMetric(report.completeness),
    uniqueness: copyMetric(report.uniqueness),
    issues: report.issues.map(copyIssue),
  };
  if (report.dimensions) nextReport.dimensions = structuredClone(report.dimensions);
  const analysis = copyAnalysis(report.analysis);
  if (analysis !== undefined) nextReport.analysis = analysis;

  return {
    id,
    createdAt,
    filename,
    report: nextReport,
    recommendations: recommendations.map((item) => ({ ...copyIssue(item), action: item.action })),
  };
};

export function createInspectionStore({ nextId, now }: StoreOptions): InspectionStore {
  // Map zachowuje kolejność wstawiania: pierwszy klucz to najstarszy zapis.
  const inspections = new Map<string, Inspection>();

  const copyStored = (inspection: Inspection): Inspection =>
    copyInspection(inspection, inspection.id, inspection.createdAt);

  return {
    save(draft) {
      const id = nextId();
      if (inspections.has(id)) return { ok: false, code: "ID_COLLISION" };

      const inspection = copyInspection(draft, id, now());
      inspections.set(id, inspection);

      if (inspections.size > MAX_INSPECTIONS) {
        const oldest = inspections.keys().next();
        if (!oldest.done) inspections.delete(oldest.value);
      }

      return { ok: true, inspection: copyStored(inspection) };
    },

    get(id) {
      const inspection = inspections.get(id);
      return inspection ? copyStored(inspection) : null;
    },
  };
}
