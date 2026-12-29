# Klasyfikacja kolumn

Moduł wyłącznie serwerowy. Bez OPENAI_API_KEY lub OPENAI_MODEL zwraca DISABLED.
Model musi obsługiwać Structured Outputs w Chat Completions. Klucz trzymaj
w środowisku procesu, nigdy w NEXT_PUBLIC ani w repozytorium.

Test lokalny bez sieci z katalogu głównego projektu

```sh
node --test apps/web/src/features/classification/provider/provider.test.mjs
```

Opcjonalna próba płatna tylko lokalnie, po ustawieniu obu zmiennych i zgodzie
operatora. Użyj wyłącznie syntetycznych metadanych.

```sh
node --input-type=module -e 'import {classifyColumns} from "./apps/web/src/features/classification/provider/index.ts"; console.log((await classifyColumns([{id:"c1",alias:"EMAIL",format:"EMAIL"}])).status)'
```

Oczekiwany status COMPLETED. ID c1–c20 oznaczają pozycje w partii.
Sugestie wymagają oceny człowieka. Nie przekazuj oryginalnych nagłówków,
treści rekordów ani opisów. Testy CI używają wyłącznie atrap.
