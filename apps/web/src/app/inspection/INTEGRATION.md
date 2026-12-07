# Integracja UI ↔ API (CHECK-57)

## Klient HTTP

Lokalizacja: `apps/web/src/app/inspection/inspection.tsx`

- Funkcja `request(url, init?)` — wspólny `fetch` z `cache: "no-store"`.
- `POST /api/inspections` — `FormData` z polem `file` (multipart ustawia przeglądarka).
- `GET /api/inspections/{id}` — `encodeURIComponent(id)` w ścieżce.
- Lokalne typy odpowiedzi: `Response` / `Inspection` / `Metric` / `Issue` w tym samym pliku.
- Docelowo: przenieść typy do wspólnego kontraktu repo i podmienić importy.

## Demo bez API

- Przycisk „Pokaż przykładowy raport” oraz `/inspection?demo=1` ładują obiekt `demo` w pamięci klienta (bez HTTP).
- Odczyt ID `demo-bad` też serwuje ten sam raport lokalnie.

## Po wpięciu endpointów

1. `POST` z poprawnym CSV → `ok: true` + `inspection`.
2. `GET` po zwróconym `id`.
3. Błędy `{ ok: false, code, record? }` mapowane w słowniku `errors`.
4. Przykłady: `id,name\n1,A\n2,B` → 4/4 i 2/2; wadliwy zbiór → 5/6, 2/3 + issues.
