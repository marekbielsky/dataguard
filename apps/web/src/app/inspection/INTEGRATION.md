# Integracja UI ↔ API (CHECK-57)

## Klient HTTP

Lokalizacja: `apps/web/src/app/inspection/inspection.tsx`

- Funkcja `request(url, init?)` — wspólny `fetch` z `cache: "no-store"`.
- `POST /api/inspections` — `FormData` z polem `file` (multipart ustawia przeglądarka).
- `GET /api/inspections/{id}` — `encodeURIComponent(id)` w ścieżce.
- Typy odpowiedzi pochodzą ze wspólnego kontraktu `@/features/inspection/contract`.

## Demo bez API

- Przycisk „Pokaż przykładowy raport” oraz `/inspection?demo=1` ładują obiekt `demo` w pamięci klienta (bez HTTP).
- Odczyt ID `demo-bad` też serwuje ten sam raport lokalnie.

## Backend (Route Handlers)

| Trasa | Plik |
| --- | --- |
| `POST /api/inspections` | `src/app/api/inspections/route.ts` |
| `GET /api/inspections/{id}` | `src/app/api/inspections/[id]/route.ts` |

Przepływ (`src/features/inspection/server/run-inspection.ts`):
limit 256 KiB → dekodowanie UTF-8 → `parseCsv` (CHECK-59) → `assessQuality` z kluczem `id` (CHECK-60)
→ `buildRecommendations` (CHECK-61) → `store.save` (CHECK-62, pamięć procesu, max 20 wpisów).

Kody HTTP: 201 zapis, 200 odczyt, 400 `INVALID_INPUT`, 413 `FILE_TOO_LARGE`,
422 błędy kodowania i CSV, 404 `NOT_FOUND`, 500 `ID_COLLISION`.

## Weryfikacja endpointów

1. `POST` z poprawnym CSV → `ok: true` + `inspection`.
2. `GET` po zwróconym `id`.
3. Błędy `{ ok: false, code, record? }` mapowane w słowniku `errors`.
4. Przykłady: `id,name\n1,A\n2,B` → 4/4 i 2/2; wadliwy zbiór → 5/6, 2/3 + issues.
