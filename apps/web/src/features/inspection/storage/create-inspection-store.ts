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
} from '../contract'
import type { Profile } from '../analysis/profile'

export type { Inspection, InspectionDraft }
export type SaveResult =
  | { ok: true; inspection: Inspection }
  | { ok: false; code: 'ID_COLLISION' }
export type InspectionStore = {
  save(draft: InspectionDraft): SaveResult
  get(id: string): Inspection | null
}
export type StoreOptions = { nextId: () => string; now: () => string }

const MAX_INSPECTIONS = 20

const copyMetric = ({ numerator, denominator, ratio }: Metric): Metric => ({
  numerator,
  denominator,
  ratio,
})

const copyIssue = ({ code, column, records }: QualityIssue): QualityIssue => ({
  code,
  column,
  records: [...records],
})

const copyProfile = ({ column, format, matched, total, exceptions }: Profile): Profile => ({
  column,
  format,
  matched,
  total,
  exceptions: [...exceptions],
})

/** Głęboka kopia analysis; brak pola w starszym raporcie nie tworzy pustego profilu. */
const copyAnalysis = (analysis: QualityAnalysis | undefined): QualityAnalysis | undefined => {
  if (analysis === undefined) return undefined
  return {
    profiles: analysis.profiles.map(copyProfile),
  }
}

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
  }
  const analysis = copyAnalysis(report.analysis)
  if (analysis !== undefined) nextReport.analysis = analysis

  return {
    id,
    createdAt,
    filename,
    report: nextReport,
    recommendations: recommendations.map((item) => ({ ...copyIssue(item), action: item.action })),
  }
}

export function createInspectionStore({ nextId, now }: StoreOptions): InspectionStore {
  // Map zachowuje kolejność wstawiania: pierwszy klucz to najstarszy zapis.
  const inspections = new Map<string, Inspection>()

  const copyStored = (inspection: Inspection): Inspection =>
    copyInspection(inspection, inspection.id, inspection.createdAt)

  return {
    save(draft) {
      const id = nextId()
      if (inspections.has(id)) return { ok: false, code: 'ID_COLLISION' }

      const inspection = copyInspection(draft, id, now())
      inspections.set(id, inspection)

      if (inspections.size > MAX_INSPECTIONS) {
        const oldest = inspections.keys().next()
        if (!oldest.done) inspections.delete(oldest.value)
      }

      return { ok: true, inspection: copyStored(inspection) }
    },

    get(id) {
      const inspection = inspections.get(id)
      return inspection ? copyStored(inspection) : null
    },
  }
}
