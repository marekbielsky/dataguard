## Jira

- **Identyfikator:** `CHECK-…`
- **Epik / Sprint (opcjonalnie):** 
- **Link:** 

## Typ zmiany

- [ ] FE / UI (`apps/web`)
- [ ] Backend / API
- [ ] Moduł domenowy (parse / quality / recommendations / store)
- [ ] DevOps / CI / docs
- [ ] Inne: 

## Opis zmian

<!-- Co zostało zrobione i dlaczego (1–5 zdań). -->

## Zakres plików

<!-- Kluczowe ścieżki, np. apps/web/src/app/inspection/ -->

## Plan testów

Jak sprawdzić lokalnie / na preview:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm build
# opcjonalnie (CI robi to zawsze):
# pnpm test:e2e:http
pnpm dev   # jeśli dotyczy UI
```

- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test:unit`
- [ ] `pnpm build`
- [ ] `pnpm test:e2e:http` (lub zielone CI **E2E HTTP**)
- [ ] `pnpm dev` / ręczne sprawdzenie UI (jeśli dotyczy)
- [ ] Kontrakt API / integracja (jeśli dotyczy)

**Scenariusze UI / API (wypełnij lub skreśl):**

- [ ] 
- [ ] 

## Lista kontrolna

- [ ] Tytuł PR ma identyfikator Jira (np. `CHECK-58: …`)
- [ ] Commity mają identyfikator Jira
- [ ] Gałąź nazwana sensownie (np. `CHECK-58-…`)
- [ ] `pnpm-lock.yaml` zaktualizowany **razem** ze zmianą zależności (jeśli dotyczy)
- [ ] Brak sekretów, tokenów i plików `.env` w diffie
- [ ] Dokumentacja zaktualizowana (README / `docs/` / notatka integracyjna), jeśli trzeba
- [ ] CI przechodzi (quality: lint/typecheck/unit/build + e2e-http)
- [ ] Nie scalam samodzielnie — czekam na review

## Wpływ na integrację (CHECK-57 / zespół)

<!-- Dla Damiana i autorów modułów: kontrakt, endpointy, typy, breaking changes. Napisz „brak”, jeśli nie dotyczy. -->

- **Klient / API / typy:** 
- **Do weryfikacji po merge:** 

## Uwagi / ryzyka / follow-upy

<!-- Breaking changes, blokady, znane ograniczenia. -->

## Screenshoty (opcjonalnie, UI)

<!-- Wklej zrzuty szeroki / wąski ekran. -->
