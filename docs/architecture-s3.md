# Architektura Sprint 3 (integracja)

- `analyzeInspectionFile` — jedno parsowanie CSV + profile/contacts/IQR/similarity.
- `runInspection` / `registerDataset` korzystają z tego samego use case.
- Risk subjects i RequestPorts czytają `catalog-store`, `inspection-store`, `risk-store` (source CATALOG).
- DEMO fixtures tylko w testach / jawnych stubach; publiczny flow = pusta baza.
- Stan w RAM jednego procesu Node; restart czyści dane.
- Brak transakcji między magazynami: przy błędzie zapisu katalogu inspekcja może zostać.
