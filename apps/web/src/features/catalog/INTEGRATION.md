# Katalog zbiorów — notatka integracyjna (PR #15)

## Typy

- Publiczne DTO: `features/catalog/contract.ts`
- `CatalogDataset`, `CatalogVersion`, kody `CatalogError`
- `Metric` z `features/inspection/contract`, `Contact` z `analysis/contacts`
- `aiStatus` zawsze `NOT_REQUESTED` w tym sprincie

## Endpointy

| Metoda | Ścieżka | Sukces |
| --- | --- | --- |
| GET | `/api/catalog/datasets` | 200 lista `{ dataset, latestVersion }[]` |
| POST | `/api/catalog/datasets` | 201 `{ dataset, version }` multipart |
| GET | `/api/catalog/datasets/{datasetId}` | 200 `{ dataset, versions[] }` (najnowsza pierwsza) |
| GET | `/api/catalog/versions/{datasetVersionId}` | 200 `{ version }` — punkt dla #13/#12/integratora |

`Cache-Control: no-store`, `dynamic = force-dynamic`.

## Powiązanie z inspekcją

Przepływ rejestracji (`server/register-dataset.ts`):

1. Walidacja metadanych (przed analizą)
2. `parseCsv` + `classifyContacts(parsed.dataset)`
3. `runInspection(file)` — drugi parse tego samego pliku ≤ 256 KiB (izolacja PR)
4. Zapis snapshotu wersji z `inspectionId`, metrykami i `contacts`

Snapshot quality/contacts w katalogu przeżywa ewakuację raportu z limitu 20 w magazynie inspekcji.
Link do pełnego raportu: UI pokazuje `inspectionId` + instrukcję odczytu w `/inspection`.

## Magazyn

- RAM jednego procesu (`create-catalog-store` + singleton `globalThis`)
- Głębokie kopie; bez File, rows, komórek
- Limit pojemności wersji (domyślnie 500) → jawny `CAPACITY`
- Restart czyści stan; brak współdzielenia między workerami
- Brak atomowości krzyżowej z magazynem inspekcji

## UI

- `/catalog` — lista + rejestracja
- `/catalog/[datasetId]?datasetVersionId=` — historia, snapshot, dodanie wersji

## Ograniczenia Sprintu 3

Brak auth, trwałości, egzekwowania ról. Visibility/owner/steward = deklaracje demonstracyjne.
Piąty PR Marka: wspólna nawigacja, deep-link inspekcji, jedno parsowanie.
