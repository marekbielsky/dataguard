import type { CatalogVersion } from "../catalog/contract";
import type { Suggestion } from "../classification/provider";
import { assessSignals } from "./index";

export function PrivacyNotice({
  version,
  columns,
}: {
  version: CatalogVersion;
  columns?: Suggestion[];
}) {
  const result = assessSignals(
    version,
    columns ? { datasetVersionId: version.datasetVersionId, columns } : undefined,
  );
  return (
    <section className="dg-panel" aria-label="Weryfikacja prywatności">
      <h2>Weryfikacja prywatności</h2>
      <p>Deklaracja danych osobowych — {version.personalDataStatus}</p>
      {result.requiresExplanation && (
        <p role="alert">
          Wykryte sygnały są sprzeczne z deklaracją NO. Wyjaśnij je z właścicielem i zarejestruj
          nową wersję z poprawną deklaracją przed ponownym złożeniem wniosku.
        </p>
      )}
      {result.requiresDpo && <p>Potrzebna weryfikacja IOD.</p>}
      {result.signals.length ? (
        <ul>
          {result.signals.map((s) => (
            <li key={s.source + s.columnId + s.code}>
              {s.columnId} · {s.code} · {s.source === "AI" ? "sugestia AI" : "reguła lokalna"}
            </li>
          ))}
        </ul>
      ) : (
        <p>Brak sygnałów nie potwierdza braku danych osobowych.</p>
      )}
      <a href={"/quality/" + encodeURIComponent(version.datasetVersionId)}>
        Sprawdź jakość tej wersji →
      </a>
    </section>
  );
}
