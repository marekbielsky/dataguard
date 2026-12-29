import type { CatalogVersion } from "../catalog/contract";
import { compareVersions } from "./compare";
const labels = {
  declaredOrigin: "Źródło",
  processingDescription: "Przetwarzanie",
  ownerId: "Właściciel",
  stewardId: "Opiekun danych",
};
export function Lineage({
  selected,
  versions,
}: {
  selected: CatalogVersion;
  versions: CatalogVersion[];
}) {
  const { history, change } = compareVersions(selected, versions);
  return (
    <section
      className="dg-panel"
      aria-labelledby="lineage-title"
      style={{ overflowWrap: "anywhere" }}
    >
      <h2 id="lineage-title">Pochodzenie i zmiany w wersji {selected.version}</h2>
      <p>Kolejność rejestracji wersji w katalogu</p>
      <ol>
        {history.map((v) => (
          <li
            key={v.datasetVersionId}
            aria-current={v.datasetVersionId === selected.datasetVersionId ? "step" : undefined}
          >
            v{v.version} · {v.createdAt}{" "}
            {v.datasetVersionId === selected.datasetVersionId ? "(wybrana)" : null}
          </li>
        ))}
      </ol>
      <dl>
        <dt>Deklarowane źródło</dt>
        <dd>{selected.declaredOrigin}</dd>
        <dt>Opis przetwarzania</dt>
        <dd>{selected.processingDescription}</dd>
        <dt>Właściciel</dt>
        <dd>{selected.ownerId}</dd>
        <dt>Opiekun danych</dt>
        <dd>{selected.stewardId}</dd>
      </dl>
      {change ? (
        <>
          <h3>Względem v{change.previous}</h3>
          <ul>
            <li>Dodane kolumny — {change.added.join(", ") || "brak"}</li>
            <li>Usunięte kolumny — {change.removed.join(", ") || "brak"}</li>
            <li>
              Zmiana liczby rekordów — {change.records > 0 ? "+" : ""}
              {change.records}
            </li>
            {change.metadata.map(({ field, before, after }) => (
              <li key={field}>
                {labels[field]} — {before} → {after}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Pierwsza wersja w katalogu. Brak wcześniejszej wersji do porównania.</p>
      )}
    </section>
  );
}
