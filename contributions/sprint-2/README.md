# Sprint 2 — skrzynka dostaw kodu

> **Status: zintegrowane (CHECK-57).** Wszystkie cztery moduły zostały przeniesione do
> `apps/web/src/features/inspection/`, a ich typy zebrano we wspólnym `contract.ts`.
> Foldery `CHECK-*` zostają puste (z `.gitkeep`) na wypadek poprawek.

Miejsce na **pojedyncze pliki TypeScript** od wykonawców CHECK-59–62.
To **nie jest** kod produkcyjny aplikacji. Integrator (Damian, CHECK-57)
przenosi zaakceptowane pliki do:

`apps/web/src/features/inspection/`

| Jira | Plik do oddania | Docelowo po integracji |
| --- | --- | --- |
| CHECK-59 | `CHECK-59/parse-csv.ts` | `…/import/parse-csv.ts` |
| CHECK-60 | `CHECK-60/assess-quality.ts` | `…/quality/assess-quality.ts` |
| CHECK-61 | `CHECK-61/build-recommendations.ts` | `…/recommendations/build-recommendations.ts` |
| CHECK-62 | `CHECK-62/create-inspection-store.ts` | `…/storage/create-inspection-store.ts` |

## Jak oddać pracę

1. Gałąź od `main`, nazwa z ID Jira, np. `CHECK-59-parse-csv`.
2. Dodaj **tylko** swój plik `.ts` we właściwym katalogu poniżej (bez innych zmian, o ile nie uzgodniono inaczej).
3. Otwórz **osobny PR do `main`** (gałąź główna repo — `CONTRIBUTING.md`).
4. Tytuł PR: `CHECK-59: parse-csv` (analogicznie dla pozostałych).
5. W karcie Jira: link do PR + wynik lokalnych sprawdzeń **albo** „do weryfikacji u integratora”.
6. Status karty po oddaniu: **In QA**.

## Uwagi techniczne

- Katalog `contributions/` leży **poza** `apps/web`, więc domyślne `pnpm lint` / `typecheck` / `build` (workspace `@dataguard/web`) **nie wciągają** tych plików do builda produkcyjnego.
- Nie umieszczaj tu sekretów ani `.env`.
- Nie dodawaj tu pełnych aplikacji ani zależności — wyłącznie uzgodniony plik modułu.
