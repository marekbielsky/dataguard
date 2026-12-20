# Contributing

## Gałęzie

- Gałąź główna: `main`
- Każde zadanie realizuj na osobnej gałęzi (np. `CHECK-2-repository`)

## Commity i Pull Requesty

- W tytule PR i w komunikatach commitów umieszczaj identyfikator zadania z Jiry (np. `CHECK-2`)
- Scalanie tylko po code review
- Nie scalaj własnych PR bez przeglądu


## Szablon Pull Requesta

Przy tworzeniu PR w GitHub (UI lub `gh pr create` bez własnego `--body`)
automatycznie wstawiany jest szablon z pliku:

`.github/pull_request_template.md`

Wypełnij wszystkie sekcje. Minimalnie: **Jira**, **Opis**, **Plan testów**, **Lista kontrolna**.

Przykład tytułu: `CHECK-58: UI inspekcji CSV`


## Zależności

- Jedyny menedżer pakietów: **pnpm**
- Przy zmianie zależności aktualizuj i commituj `pnpm-lock.yaml` w tym samym PR
- Instalacja w CI i lokalnie: `pnpm install --frozen-lockfile`

## Bezpieczeństwo

- Nie commituj sekretów, tokenów ani plików `.env`
- Do przykładów konfiguracji używaj wyłącznie `.env.example` bez wartości poufnych

## Kontrola jakości przed PR

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm build
# opcjonalnie pełny flow HTTP (build + start + stop):
pnpm test:e2e:http
```

GitHub Actions (`CI`) na **każdym PR do `main`** oraz **pushu/merge do `main`** uruchamia:

1. **quality** — lint, typecheck, unit, build
2. **e2e-http** — `pnpm test:e2e:http` (katalog → inspekcja → risk → wniosek)

Deploy Render startuje dopiero po **udanym** workflow CI na `main`.
