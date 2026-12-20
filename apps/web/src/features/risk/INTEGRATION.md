# Ocena ryzyka — notatka integracyjna (PR #13)

## Ścieżki

- Domeną: `features/risk/` (`contract`, `questions`, `evaluate-risk`, `validation`, `storage`, `server`)
- API: `app/api/risk/subjects`, `app/api/risk/assessments`, `app/api/risk/assessments/[assessmentId]`
- UI: `/risk`, `/risk/[assessmentId]`, `?datasetVersionId=`

## Adapter katalogu (piąty PR Marka)

Produkcyjna trasa POST używa `resolveDemoSubject` (2 stałe DEMO).
Zamień composition root na:

```ts
resolveSubject: async (id) => {
  const res = await fetchCatalogVersion(id); // GET /api/catalog/versions/{id}
  if (!res) return null;
  return {
    datasetId: res.datasetId,
    datasetVersionId: res.datasetVersionId,
    version: res.version,
    name: res.name,
    inspectionId: res.inspectionId,
    personalDataStatus: res.personalDataStatus,
    source: "CATALOG",
  };
};
```

Listę `GET /api/risk/subjects` podmień na wersje z katalogu (source CATALOG).
**Nigdy** nie fallbackuj 404 katalogu na DEMO.

## Powiązania

- Formularz: `/risk?datasetVersionId=<UUID>`
- Wynik: `/risk/<assessmentId>`
- Historia: `GET /api/risk/assessments?datasetVersionId=`
- #12 (wnioski): intendedUse + datasetVersionId + opcjonalnie assessmentId — bez auto-zatwierdzania
- Wynik ryzyka **nie** zmienia owner/visibility/PDO/jakości/wniosku

## Oryginalna dostawa #13

`features/inspection/analysis/iqr/calculate-iqr.ts` — bez zmian algorytmu; do podłączenia przy inspekcji w PR Marka.
