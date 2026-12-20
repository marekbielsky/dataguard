# Integracja UI ↔ API (CHECK-57 / PR #14)

## Klient HTTP

Lokalizacja: `apps/web/src/app/inspection/inspection.tsx`

- Funkcja `request(url, init?)` — wspólny `fetch` z `cache: "no-store"`.
- `POST /api/inspections` — `FormData` z polem `file` (multipart ustawia przeglądarka).
- `GET /api/inspections/{id}` — `encodeURIComponent(id)` w ścieżce.
- Typy odpowiedzi pochodzą ze wspólnego kontraktu `@/features/inspection/contract`.
- Udany wynik zawiera profil pod `inspection.report.analysis.profiles` (PR #14).

## Demo bez API

- Przycisk „Pokaż przykładowy raport” oraz `/inspection?demo=1` ładują obiekt `demo` w pamięci klienta (bez HTTP).
- Odczyt ID `demo-bad` też serwuje ten sam raport lokalnie.
- Lokalne demo **nie** ma pola `analysis` — panel SECTION_07 pokazuje wtedy informację o niedostępnym profilu (jak starszy zapis).

## Backend (Route Handlers)

| Trasa | Plik |
| --- | --- |
| `POST /api/inspections` | `src/app/api/inspections/route.ts` |
| `GET /api/inspections/{id}` | `src/app/api/inspections/[id]/route.ts` |

Przepływ (`src/features/inspection/server/run-inspection.ts`):
limit 256 KiB → dekodowanie UTF-8 → `parseCsv` (CHECK-59) → `assessQuality` z kluczem `id` (CHECK-60)
→ `profileColumns` (PR #14) → `buildRecommendations` (CHECK-61) → `store.save` (CHECK-62, pamięć procesu, max 20 wpisów).

Profil nie zmienia `issues` ani `recommendations`. Błąd wejścia kończy obsługę przed profilowaniem i zapisem.

Kody HTTP: 201 zapis, 200 odczyt, 400 `INVALID_INPUT`, 413 `FILE_TOO_LARGE`,
422 błędy kodowania i CSV, 404 `NOT_FOUND`, 500 `ID_COLLISION`.

Magazyn (`create-inspection-store.ts`) kopiuje głęboko `analysis.profiles[].exceptions`.
Starszy raport bez `analysis` nie dostaje pustego profilu przy zapisie ani odczycie.
Wynik żyje tylko w RAM jednego procesu — restart czyści wpisy.

## Weryfikacja endpointów

1. `POST` z poprawnym CSV → `ok: true` + `inspection` z `report.analysis.profiles`.
2. `GET` po zwróconym `id` → ten sam obiekt `inspection` (głęboka równość, ten sam `createdAt`).
3. Błędy `{ ok: false, code, record? }` mapowane w słowniku `errors`.
4. Przykłady:
   - próbka A → kompletność 36/36, unikalność 9/9, `email` EMAIL 8/9 z wyjątkiem rekordu 9;
   - wyłącznie kolumna `id` → `profiles: []`;
   - wadliwy zbiór → 5/6, 2/3 + issues; profil `name` UNKNOWN przy małej próbie.
5. Testy izolacji magazynu: `node --experimental-strip-types --test apps/web/src/features/inspection/storage/create-inspection-store.test.mjs`
6. Testy profilu: `node --experimental-strip-types --test apps/web/src/features/inspection/analysis/profile/index.test.mjs`

## Testy PR #14

- Pipeline A–H (bez HTTP):  
  `node --experimental-strip-types --test apps/web/src/features/inspection/server/run-inspection.test.mjs`
- HTTP A–H (build + start + test):  
  `node scripts/run-pr14-http.mjs 3140`  
  albo ręcznie: serwer na porcie + `DATAGUARD_HTTP_BASE=http://127.0.0.1:3140 node --experimental-strip-types --test apps/web/src/features/inspection/server/http-a-h.test.mjs`
- Fixtures i asercje: `apps/web/src/features/inspection/server/pr14-fixtures.mjs`
