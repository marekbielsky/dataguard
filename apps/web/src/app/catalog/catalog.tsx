"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import type {
  CatalogDataset,
  CatalogErrorCode,
  CatalogListResponse,
  CatalogRegisterResponse,
  CatalogVersion,
} from "@/features/catalog/contract";
import "./catalog.css";

type CatalogListItem = { dataset: CatalogDataset; latestVersion: CatalogVersion };

type ListState =
  | { status: "idle" | "loading" }
  | { status: "success"; items: CatalogListItem[] }
  | { status: "error"; message: string };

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
  ID_COLLISION: "Kolizja identyfikatora. Spróbuj ponownie.",
  CAPACITY: "Magazyn katalogu jest pełny.",
};

function Panel({
  label,
  id,
  children,
  wide = false,
}: {
  label: string;
  id: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section
      className={wide ? "dg-panel dg-wide" : "dg-panel"}
      aria-labelledby={id}
      data-testid={id}
    >
      <h2 id={id}>{label}</h2>
      {children}
    </section>
  );
}

function formatError(body: { code: CatalogErrorCode; record?: number; field?: string }) {
  const base = errors[body.code] ?? "Operacja nie powiodła się.";
  const parts = [base];
  if (body.field) parts.push(`Pole: ${body.field}.`);
  if (body.record != null) parts.push(`Rekord ${body.record}.`);
  return parts.join(" ");
}

export default function CatalogPage() {
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const pending = useRef(false);

  async function loadList() {
    setList({ status: "loading" });
    try {
      const res = await fetch("/api/catalog/datasets", { cache: "no-store" });
      const body = (await res.json()) as CatalogListResponse;
      if (!body.ok) {
        setList({ status: "error", message: formatError(body) });
        return;
      }
      setList({ status: "success", items: body.datasets });
    } catch {
      setList({
        status: "error",
        message: "Nie udało się odczytać listy katalogu.",
      });
    }
  }

  useEffect(() => {
    // Pierwsze pobranie listy po montażu (klient HTTP, nie SSR).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void loadList();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFormError(null);
    setFormOk(null);
    // currentTarget po await bywa null — zachowaj referencję formularza
    const formEl = event.currentTarget;
    try {
      const form = new FormData(formEl);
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
      setFormOk(`Zapisano zbiór ${body.dataset.datasetId}, wersja ${body.version.version}.`);
      formEl.reset();
      try {
        await loadList();
      } catch {
        // rejestracja OK — błąd odświeżenia listy nie jest błędem zapisu
        setList({
          status: "error",
          message: "Zapisano zbiór, ale nie udało się odświeżyć listy.",
        });
      }
    } catch {
      setFormError("Nie udało się zarejestrować zbioru.");
      setFormOk(null);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="dg-frame" data-testid="screen-catalog">
      <header className="dg-header">
        <h1>DataGuard | Katalog zbiorów</h1>
        <code>SCREEN_ID: DATASET_CATALOG</code>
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
        Tryb demonstracyjny: dane syntetyczne, magazyn w RAM jednego procesu Node, brak
        uwierzytelniania i egzekwowania ról. Przypisania owner/steward oraz widoczność są
        deklaracjami, nie kontrolą dostępu.
      </div>

      <div className="dg-workspace">
        <div className="dg-stack">
          <Panel label="SECTION_01 · Rejestracja zbioru" id="catalog-create">
            <form onSubmit={submit}>
              <label htmlFor="name">Nazwa (wymagana)</label>
              <input id="name" name="name" required maxLength={120} disabled={busy} />

              <label htmlFor="declaredOrigin">Deklarowane źródło (wymagane)</label>
              <input
                id="declaredOrigin"
                name="declaredOrigin"
                required
                maxLength={2000}
                disabled={busy}
              />

              <label htmlFor="ownerId">
                Właściciel — ownerId, np. U-02 (wymagany dla nowego zbioru)
              </label>
              <input
                id="ownerId"
                name="ownerId"
                maxLength={120}
                disabled={busy}
                placeholder="U-02"
              />

              <label htmlFor="stewardId">Steward — stewardId, np. U-03 (wymagany)</label>
              <input
                id="stewardId"
                name="stewardId"
                required
                maxLength={120}
                disabled={busy}
                placeholder="U-03"
              />

              <label htmlFor="description">Opis (opcjonalny)</label>
              <textarea id="description" name="description" maxLength={2000} disabled={busy} />

              <label htmlFor="processingDescription">Opis przetwarzania (opcjonalny)</label>
              <textarea
                id="processingDescription"
                name="processingDescription"
                maxLength={2000}
                disabled={busy}
              />

              <label htmlFor="visibility">Widoczność (domyślnie RESTRICTED)</label>
              <select id="visibility" name="visibility" disabled={busy} defaultValue="">
                <option value="">— domyślna RESTRICTED —</option>
                <option value="RESTRICTED">RESTRICTED</option>
                <option value="CATALOG">CATALOG</option>
              </select>

              <label htmlFor="personalDataStatus">Dane osobowe (domyślnie UNDETERMINED)</label>
              <select
                id="personalDataStatus"
                name="personalDataStatus"
                disabled={busy}
                defaultValue=""
              >
                <option value="">— domyślna UNDETERMINED —</option>
                <option value="UNDETERMINED">UNDETERMINED</option>
                <option value="YES">YES</option>
                <option value="NO">NO</option>
              </select>

              <label htmlFor="file">Plik CSV (UTF-8, przecinek, do 256 KiB)</label>
              <input
                id="file"
                name="file"
                type="file"
                accept=".csv,text/csv"
                required
                disabled={busy}
                data-testid="catalog-file"
              />

              <button type="submit" disabled={busy} data-testid="catalog-submit">
                [ACT_01] Zarejestruj zbiór
              </button>
            </form>
            {formError ? (
              <p role="alert" className="dg-error" data-testid="catalog-form-error">
                {formError}
              </p>
            ) : null}
            {formOk ? (
              <p role="status" data-testid="catalog-form-ok">
                {formOk}
              </p>
            ) : null}
          </Panel>
        </div>

        <div className="dg-stack">
          <Panel label="SECTION_02 · Zbiory w katalogu" id="catalog-list">
            {list.status === "loading" ? <p role="status">Ładowanie…</p> : null}
            {list.status === "error" ? (
              <p role="alert" className="dg-error">
                {list.message}
              </p>
            ) : null}
            {list.status === "success" && list.items.length === 0 ? (
              <p data-testid="catalog-empty">Brak zarejestrowanych zbiorów w tej instancji.</p>
            ) : null}
            {list.status === "success" && list.items.length > 0 ? (
              <div className="dg-table">
                <table data-testid="catalog-list-table">
                  <thead>
                    <tr>
                      <th scope="col">Nazwa</th>
                      <th scope="col">Wersja</th>
                      <th scope="col">Właściciel</th>
                      <th scope="col">Steward</th>
                      <th scope="col">Widoczność</th>
                      <th scope="col">Dane osobowe</th>
                      <th scope="col">Szczegóły</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.items.map(({ dataset, latestVersion }) => (
                      <tr key={dataset.datasetId}>
                        <th scope="row">{latestVersion.name}</th>
                        <td>v{latestVersion.version}</td>
                        <td>{dataset.ownerId}</td>
                        <td>{latestVersion.stewardId}</td>
                        <td>{latestVersion.visibility}</td>
                        <td>{latestVersion.personalDataStatus}</td>
                        <td>
                          <Link href={`/catalog/${encodeURIComponent(dataset.datasetId)}`}>
                            Otwórz
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <p>
              <button type="button" onClick={() => void loadList()} disabled={busy}>
                Odśwież listę
              </button>
            </p>
          </Panel>
        </div>
      </div>

      <footer className="dg-footer">
        <span>DataGuard · Katalog (Sprint 3)</span>
        <strong role="status">
          STATUS: {list.status === "loading" || busy ? "PRZETWARZANIE" : "GOTOWE"}
        </strong>
      </footer>
    </main>
  );
}
