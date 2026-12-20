# DataGuard

Platforma oceny i zarządzania jakością danych dla systemów AI/analitycznych.

Projekt akademicki (monorepo). W bieżącym zakresie uruchomiony jest wyłącznie frontend demonstracyjny.

## Aktualny zakres

- Aplikacja frontendowa Next.js (`apps/web`) ze stroną informacyjną
- monorepo pnpm workspaces
- CI w GitHub Actions: lint, typecheck, unit, build, E2E HTTP (PR + `main`)

Pozostałe elementy docelowego stosu (NestJS, PostgreSQL, Redis/BullMQ, Python/Polars, OpenAI, LDAP, pełny zestaw testów) są **planowane** i nie są jeszcze wdrożone.

## Repozytorium

- Adres: [https://github.com/marekbielsky/dataguard](https://github.com/marekbielsky/dataguard)
- Widoczność: publiczne
- Gałąź główna: `main`

## Pobranie projektu

```bash
git clone https://github.com/marekbielsky/dataguard.git
cd dataguard
```

## Wymagania

| Narzędzie | Wersja |
| --- | --- |
| Node.js | 20.9+ (zalecane LTS 24, plik `.nvmrc`) |
| pnpm | 12.21.0 (`packageManager` w `package.json`) |

## Instalacja

Z katalogu głównego sklonowanego repozytorium:

```bash
pnpm install --frozen-lockfile
```

## Uruchomienie

```bash
pnpm dev
```

Aplikacja jest dostępna pod adresem [http://localhost:3000](http://localhost:3000).

## Dostępne polecenia

Uruchamiane z katalogu głównego repozytorium:

| Polecenie | Opis |
| --- | --- |
| `pnpm dev` | serwer deweloperski frontendu |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | kontrola TypeScript (`tsc --noEmit`) |
| `pnpm build` | produkcyjny build frontendu |
| `pnpm test:unit` | testy jednostkowe (`node:test`) |
| `pnpm test:e2e:http` | E2E HTTP (build → start → flow S3 → stop) |
| `pnpm test:ci` | unit + E2E HTTP (jak w CI) |

## Struktura repozytorium

```text
/
  apps/
    web/                 # frontend Next.js (App Router)
  docs/
    architecture.md      # opis architektury i stanu wdrożenia
  .github/workflows/
    ci.yml               # lint, typecheck, unit, build, E2E HTTP
  package.json
  pnpm-workspace.yaml
  pnpm-lock.yaml
```


## Sprint 2 — UI (CHECK-58)

- `/` — strona startowa z przejściem do inspekcji i przykładowego wyniku
- `/inspection` — wczytanie CSV, odczyt raportu po ID, metryki, problemy, zalecenia
- Przykładowy raport lokalnie: `/inspection?demo=1` (bez API)
- Upload CSV i GET po realnym ID wymagają endpointów CHECK-57 (`POST/GET /api/inspections`)
- Notatka integracyjna: `apps/web/src/app/inspection/INTEGRATION.md`

## Publikacja

Hosting: **Render** (darmowy Web Service, bez płatnych dodatków).

- Blueprint: `render.yaml` w katalogu głównym
- Instalacja z lockfile monorepo (`pnpm install --frozen-lockfile`)
- Build: `pnpm build` (workspace `apps/web`)
- Start: `pnpm --filter @dataguard/web start`
- Gałąź produkcyjna: `main` (automatyczne wdrożenie po push)
- Adres publiczny HTTPS: [https://dataguard-web.onrender.com](https://dataguard-web.onrender.com)

CI (GitHub Actions) na PR i na `main`: lint, typecheck, **testy unit**, build oraz **E2E HTTP**. Po udanym CI na `main` workflow **Deploy Render** wywołuje wdrożenie usługi Render przez API (mostek CD — natywny webhook GitHub App nie był dostępny dla tego repo).

Adres dashboardu: https://dashboard.render.com/web/srv-dc172hmc6qcc73cp5esg


<!-- ci-cd-verify:2026-11-22T05:18Z -->
## Licencja

Projekt akademicki — szczegóły licencji do ustalenia przez zespół.
