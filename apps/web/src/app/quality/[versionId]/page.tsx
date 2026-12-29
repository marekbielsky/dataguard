import { Alerts } from "@/features/quality-alerts/panel";
import { Suspense } from "react";
import Link from "next/link";
import { getInspectionStore } from "@/features/inspection/server/inspection-store";
import { getCatalogStore } from "@/features/catalog/server/catalog-store";
import { dashboard } from "@/features/quality-dashboard/metrics";

type Props = { params: Promise<{ versionId: string }> };
async function Results({ params }: Props) {
  const { versionId } = await params;
  const store = getCatalogStore();
  const version = store.getVersion(versionId);
  if (!version)
    return (
      <main>
        <p role="alert">Brak wersji w pamięci procesu.</p>
        <Link href="/catalog">Katalog</Link>
      </main>
    );
  const versions = (store.getDataset(version.datasetId)?.versions ?? []).sort(
    (a, b) => b.version - a.version,
  );
  const previous = versions.find((v) => v.version < version.version);
  const report = (id: string) => getInspectionStore().get(id)?.report ?? null;
  const cards = dashboard(
    report(version.inspectionId),
    previous ? report(previous.inspectionId) : null,
  );
  return (
    <main
      className="dg-stack"
      style={{ padding: "1rem", maxWidth: 1100, margin: "auto", overflowWrap: "anywhere" }}
    >
      <Link
        href={
          "/catalog/" +
          encodeURIComponent(version.datasetId) +
          "?datasetVersionId=" +
          encodeURIComponent(versionId)
        }
      >
        ← Wróć do katalogu
      </Link>
      <h1>
        Jakość danych · {version.name} · v{version.version}
      </h1>
      <nav aria-label="Wybór wersji" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {versions.map((v) => (
          <Link
            aria-current={v.datasetVersionId === versionId ? "page" : undefined}
            key={v.datasetVersionId}
            href={"/quality/" + encodeURIComponent(v.datasetVersionId)}
          >
            v{v.version}
          </Link>
        ))}
      </nav>
      <p>{previous ? "Porównanie z wersją " + previous.version : "Pierwsza wersja zbioru"}</p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 16rem),1fr))",
          gap: 16,
        }}
      >
        {cards.map(({ key, label, value, rule, message }) => (
          <section className="dg-panel" key={key}>
            <h2>{label}</h2>
            <strong>
              {value?.ratio == null
                ? "—"
                : value.ratio.toLocaleString("pl-PL", {
                    style: "percent",
                    maximumFractionDigits: 2,
                  })}
            </strong>
            {value && (
              <span>
                {" "}
                ({value.numerator}/{value.denominator})
              </span>
            )}
            <p>{message}</p>
            <p>{rule}</p>
          </section>
        ))}
      </div>
      <Alerts key={version.datasetId} datasetId={version.datasetId} cards={cards} />
    </main>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<p role="status">Wczytywanie raportu…</p>}>
      <Results {...props} />
    </Suspense>
  );
}
