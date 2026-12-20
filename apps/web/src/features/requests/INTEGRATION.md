# Wnioski o wykorzystanie danych — INTEGRATION (PR #12)

## API
- `GET/POST /api/requests`
- `GET/PATCH /api/requests/{requestId}`
- `POST /api/requests/{requestId}/submit`
- `GET /api/requests/subjects`

## Porty (DI)
`RequestPorts`: resolveSubject, listSubjects, hasInspection, resolveRisk.
Na #12: `createDemoPorts()` + `resolveDemoActor` (U-01/U-02).
Piąty PR Marka: CATALOG z #15, hasInspection z magazynu inspekcji #14, resolveRisk z #13.
**Nigdy** fallback DEMO po błędzie CATALOG.

## UI
- `/requests`, `/requests/[requestId]`, `?datasetVersionId=`
- findSimilar pozostaje w `analysis/similarity` — bez podłączenia do decyzji wniosku.

## Reguły
T01 DRAFT, T02 edycja DRAFT + czyszczenie dowodów, T03 SUBMITTED (read-only).
Złożenie ≠ zatwierdzenie. Role po T03 to prognoza (DS, CO, DPO?), nie T04.
