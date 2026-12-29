"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Lineage } from "@/features/lineage/lineage";
import { ClassificationPanel } from "@/features/classification/ui/panel";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type {
  CatalogDatasetResponse,
  CatalogErrorCode,
  CatalogRegisterResponse,
  CatalogVersion,
} from "@/features/catalog/contract";
import "../catalog.css";

const errors: Partial<Record<CatalogErrorCode, string>> = {
  INVALID_INPUT: "Nieprawidłowe dane wejściowe.",
  FILE_TOO_LARGE: "Plik przekracza 256 KiB.",
  INVALID_ENCODING: "Plik musi mieć kodowanie UTF-8.",
  EMPTY_FILE: "Plik jest pusty.",
  INVALID_HEADER: "Nieprawidłowe nagłówki.",
  BAD_CSV: "Nieprawidłowa składnia CSV.",
  ROW_WIDTH: "Liczba pól różni się od nagłówka.",
  NO_ROWS: "Brak rekordów danych.",
  NOT_FOUND: "Nie znaleziono zasobu.",
  ID_COLLISION: "Kolizja identyfikatora.",
  CAPACITY: "Magazyn katalogu jest pełny.",
};

function formatError(body: { code: CatalogErrorCode; record?: number; field?: string }) {
  const base = errors[body.code] ?? "Operacja nie powiodła się.";
  const parts = [base];
  if (body.field) parts.push(`Pole: ${body.field}.`);
  if (body.record != null) parts.push(`Rekord ${body.record}.`);
  return parts.join(" ");
}

function Panel({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <section className="dg-panel" aria-labelledby={id} data-testid={id}>
      <h2 id={id}>{label}</h2>
      {children}
    </section>
  );
}

function metricText(m: { numerator: number; denominator: number; ratio: number | null }) {
  const pct = m.ratio === null ? "—" : `${(m.ratio * 100).toFixed(1).replace(/\.0$/, "")}%`;
  return `${pct} (${m.numerator}/${m.denominator})`;
}

function scorePct(score: number) {
  return `${(score * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

export default function DatasetDetailPage({ datasetId }: { datasetId: string }) {
  const search = useSearchParams();
  const wantedVersion = search.get("datasetVersionId");
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "success"; payload: Extract<CatalogDatasetResponse, { ok: true }> }
  >({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const pending = useRef(false);

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const res = await fetch(`/api/catalog/datasets/${encodeURIComponent(datasetId)}`, {
        cache: "no-store",
      });
      const body = (await res.json()) as CatalogDatasetResponse;
      if (!body.ok) {
        setState({ status: "error", message: formatError(body) });
        return;
      }
      setState({ status: "success", payload: body });
    } catch {
      setState({ status: "error", message: "Nie udało się odczytać zbioru." });
    }
  }, [datasetId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount / datasetId change
    void load();
  }, [load]);

  const selected: CatalogVersion | null = useMemo(() => {
    if (state.status !== "success") return null;
    const versions = state.payload.versions;
    if (wantedVersion) {
      return versions.find((v) => v.datasetVersionId === wantedVersion) ?? null;
    }
    return versions[0] ?? null;
  }, [state, wantedVersion]);

  async function addVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFormError(null);
    // currentTarget po await bywa null — zachowaj referencję formularza
    const formEl = event.currentTarget;
    try {
      const form = new FormData(formEl);
      form.set("datasetId", datasetId);
      const res = await fetch("/api/catalog/datasets", {
        method: "POST",
        body: form,
        cache: "no-store",
      });
      const body = (await res.json()) as CatalogRegisterResponse;
      if (!body.ok) {
        setFormError(formatError(body));
        return;
      }
      formEl.reset();
      try {
        await load();
      } catch {
        // wersja zapisana — błąd odświeżenia nie jest błędem zapisu
        setState({
          status: "error",
          message: "Zapisano wersję, ale nie udało się odświeżyć widoku.",
        });
      }
    } catch {
      setFormError("Nie udało się dodać wersji.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="dg-frame" data-testid="screen-catalog-dataset">
      <header className="dg-header">
        <h1>DataGuard | Szczegóły zbioru</h1>
        <code>datasetId: {datasetId}</code>
      </header>
      <nav className="dg-nav" aria-label="Nawigacja główna">
        <Link href="/">[NAV_01] Start</Link>
        <Link href="/inspection">[NAV_02] Inspekcja</Link>
        <Link href="/catalog" aria-current="page">
          [NAV_03] Katalog
        </Link>
        <Link href="/risk">[NAV_04] Ryzyko</Link>
        <Link href="/requests">[NAV_05] Wnioski</Link>
      </nav>

      <div className="dg-note" role="note">
        Snapshot wersji jest niezmienny. Wyniki klasyfikacji są przechowywane oddzielnie. Visibility
        i personalDataStatus to deklaracje. Magazyn w RAM.
      </div>

      {state.status === "loading" ? <p role="status">Ładowanie…</p> : null}
      {state.status === "error" ? (
        <p role="alert" className="dg-error" data-testid="catalog-dataset-error">
          {state.message}
        </p>
      ) : null}

      {state.status === "success" ? (
        <div className="dg-workspace">
          <div className="dg-stack">
            <Panel label="SECTION_01 · Historia wersji" id="catalog-version-list">
              <p>
                Właściciel (stały): <strong>{state.payload.dataset.ownerId}</strong>
              </p>
              <div className="dg-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Wersja</th>
                      <th scope="col">Nazwa</th>
                      <th scope="col">Utworzono</th>
                      <th scope="col">ID wersji</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.payload.versions.map((v) => (
                      <tr key={v.datasetVersionId}>
                        <th scope="row">
                          <Link
                            href={`/catalog/${encodeURIComponent(datasetId)}?datasetVersionId=${encodeURIComponent(v.datasetVersionId)}`}
                          >
                            v{v.version}
                          </Link>
                        </th>
                        <td>{v.name}</td>
                        <td>{new Date(v.createdAt).toLocaleString("pl-PL")}</td>
                        <td>
                          <code>{v.datasetVersionId}</code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel label="SECTION_02 · Nowa wersja" id="catalog-add-version">
              <form onSubmit={addVersion}>
                <input type="hidden" name="datasetId" value={datasetId} />
                <label htmlFor="name">Nazwa</label>
                <input id="name" name="name" required maxLength={120} disabled={busy} />
                <label htmlFor="declaredOrigin">Deklarowane źródło</label>
                <input
                  id="declaredOrigin"
                  name="declaredOrigin"
                  required
                  maxLength={2000}
                  disabled={busy}
                />
                <label htmlFor="stewardId">Steward</label>
                <input
                  id="stewardId"
                  name="stewardId"
                  required
                  maxLength={120}
                  disabled={busy}
                  defaultValue={state.payload.versions[0]?.stewardId ?? "U-03"}
                />
                <label htmlFor="ownerId">
                  OwnerId (opcjonalnie; musi być równy stałemu właścicielowi{" "}
                  {state.payload.dataset.ownerId})
                </label>
                <input
                  id="ownerId"
                  name="ownerId"
                  maxLength={120}
                  disabled={busy}
                  placeholder={state.payload.dataset.ownerId}
                />
                <label htmlFor="description">Opis</label>
                <textarea id="description" name="description" maxLength={2000} disabled={busy} />
                <label htmlFor="processingDescription">Przetwarzanie</label>
                <textarea
                  id="processingDescription"
                  name="processingDescription"
                  maxLength={2000}
                  disabled={busy}
                />
                <label htmlFor="visibility">Widoczność (puste = dziedzicz)</label>
                <select id="visibility" name="visibility" disabled={busy} defaultValue="">
                  <option value="">— dziedzicz —</option>
                  <option value="RESTRICTED">RESTRICTED</option>
                  <option value="CATALOG">CATALOG</option>
                </select>
                <label htmlFor="personalDataStatus">Dane osobowe (puste = dziedzicz)</label>
                <select
                  id="personalDataStatus"
                  name="personalDataStatus"
                  disabled={busy}
                  defaultValue=""
                >
                  <option value="">— dziedzicz —</option>
                  <option value="UNDETERMINED">UNDETERMINED</option>
                  <option value="YES">YES</option>
                  <option value="NO">NO</option>
                </select>
                <label htmlFor="file">Plik CSV</label>
                <input
                  id="file"
                  name="file"
                  type="file"
                  accept=".csv,text/csv"
                  required
                  disabled={busy}
                />
                <button type="submit" disabled={busy}>
                  [ACT_02] Dodaj wersję
                </button>
              </form>
              {formError ? (
                <p role="alert" className="dg-error">
                  {formError}
                </p>
              ) : null}
            </Panel>
          </div>

          <div className="dg-stack">
            {wantedVersion && !selected ? (
              <p role="alert" className="dg-error" data-testid="catalog-version-missing">
                Wskazana wersja nie należy do tego zbioru lub nie istnieje.
              </p>
            ) : null}
            {selected ? (
              <div data-testid="catalog-version-details">
                <Lineage selected={selected} versions={state.payload.versions} />
                <Panel label="SECTION_03 · Metadane wersji" id="version-meta">
                  <div className="dg-table">
                    <table>
                      <tbody>
                        <tr>
                          <th scope="row">Nazwa</th>
                          <td>{selected.name}</td>
                        </tr>
                        <tr>
                          <th scope="row">Wersja</th>
                          <td>v{selected.version}</td>
                        </tr>
                        <tr>
                          <th scope="row">datasetVersionId</th>
                          <td>
                            <code>{selected.datasetVersionId}</code>
                          </td>
                        </tr>
                        <tr>
                          <th scope="row">Opis</th>
                          <td>{selected.description || "Brak informacji"}</td>
                        </tr>
                        <tr>
                          <th scope="row">Źródło</th>
                          <td>{selected.declaredOrigin}</td>
                        </tr>
                        <tr>
                          <th scope="row">Przetwarzanie</th>
                          <td>{selected.processingDescription || "Brak informacji"}</td>
                        </tr>
                        <tr>
                          <th scope="row">Właściciel / Steward</th>
                          <td>
                            {selected.ownerId} / {selected.stewardId}
                          </td>
                        </tr>
                        <tr>
                          <th scope="row">Widoczność</th>
                          <td>{selected.visibility}</td>
                        </tr>
                        <tr>
                          <th scope="row">Dane osobowe</th>
                          <td>{selected.personalDataStatus}</td>
                        </tr>
                        <tr>
                          <th scope="row">Plik</th>
                          <td>{selected.filename}</td>
                        </tr>
                        <tr>
                          <th scope="row">Wiersze × kolumny</th>
                          <td>
                            {selected.rowCount} × {selected.columnCount}
                          </td>
                        </tr>
                        <tr>
                          <th scope="row">Nagłówki</th>
                          <td>{selected.headers.join(", ")}</td>
                        </tr>
                        <tr>
                          <th scope="row">Kompletność</th>
                          <td>{metricText(selected.quality.completeness)}</td>
                        </tr>
                        <tr>
                          <th scope="row">Unikalność</th>
                          <td>{metricText(selected.quality.uniqueness)}</td>
                        </tr>
                        <tr>
                          <th scope="row">inspectionId</th>
                          <td>
                            <code>{selected.inspectionId}</code>
                            <p>
                              Otwórz <Link href="/inspection">/inspection</Link> i wklej ID w pole
                              odczytu raportu (deep-link w piątym PR).
                            </p>
                          </td>
                        </tr>
                        <tr>
                          <th scope="row">AI</th>
                          <td>Wyniki w sekcji klasyfikacji poniżej</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </Panel>

                <ClassificationPanel key={selected.datasetVersionId} version={selected} />
                <Panel label="SECTION_04 · Sygnały kontaktowe" id="catalog-contact-table">
                  <p>
                    Siła reguły to heurystyka (nie confidence modelu). UNKNOWN ≠ brak danych
                    osobowych.
                  </p>
                  <div className="dg-table">
                    <table data-testid="catalog-contact-table">
                      <thead>
                        <tr>
                          <th scope="col">Kolumna</th>
                          <th scope="col">Etykieta</th>
                          <th scope="col">Dopasowania</th>
                          <th scope="col">Nagłówek</th>
                          <th scope="col">Siła reguły</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.contacts.map((c) => (
                          <tr key={c.column}>
                            <th scope="row">{c.column}</th>
                            <td>{c.label === "UNKNOWN" ? "Nieustalono" : c.label}</td>
                            <td>
                              {c.label === "UNKNOWN" ? `— / ${c.total}` : `${c.matched}/${c.total}`}
                            </td>
                            <td>{c.headerMatch ? "Tak" : "Nie"}</td>
                            <td>{c.label === "UNKNOWN" ? "—" : scorePct(c.score)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <footer className="dg-footer">
        <span>DataGuard · Katalog</span>
        <strong role="status">
          STATUS: {busy || state.status === "loading" ? "PRZETWARZANIE" : "GOTOWE"}
        </strong>
      </footer>
    </main>
  );
}
