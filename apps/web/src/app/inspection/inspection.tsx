"use client";

import {
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import type {
  Inspection,
  InspectionApiResponse,
  InspectionErrorCode,
  IssueCode,
  Metric,
  QualityIssue as Issue,
} from "@/features/inspection/contract";
import type { Format, Profile } from "@/features/inspection/analysis/profile";
import "./inspection.css";

type ViewState =
  | { status: "idle" | "loading" }
  | { status: "success"; result: Inspection }
  | { status: "error"; message: string };

const sampleIssues: Issue[] = [
  { code: "MISSING_VALUE", column: "name", records: [3] },
  { code: "DUPLICATE_KEY", column: "id", records: [2, 3] },
];

const demo: Inspection = {
  id: "demo-bad",
  filename: "produkty-z-bledami.csv",
  createdAt: "2026-12-07T10:00:00.000Z",
  report: {
    rowCount: 3,
    completeness: { numerator: 5, denominator: 6, ratio: 5 / 6 },
    uniqueness: { numerator: 2, denominator: 3, ratio: 2 / 3 },
    issues: sampleIssues,
  },
  recommendations: [
    { ...sampleIssues[0], action: "Sprawdź brakujące wartości w źródle." },
    {
      ...sampleIssues[1],
      action: "Porównaj rekordy z tym samym kluczem przed scaleniem.",
    },
  ],
};

const issueNames: Record<IssueCode, string> = {
  MISSING_VALUE: "Brak wartości",
  DUPLICATE_KEY: "Powtórzony klucz",
  MISSING_KEY_COLUMN: "Brak kolumny klucza",
};

const errors: Record<InspectionErrorCode, string> = {
  INVALID_INPUT: "Nieprawidłowy plik wejściowy.",
  FILE_TOO_LARGE: "Plik przekracza 256 KiB.",
  INVALID_ENCODING: "Plik musi mieć kodowanie UTF-8.",
  EMPTY_FILE: "Plik jest pusty.",
  INVALID_HEADER: "Nieprawidłowe nagłówki.",
  BAD_CSV: "Nieprawidłowa składnia CSV.",
  ROW_WIDTH: "Liczba pól różni się od nagłówka.",
  NO_ROWS: "Brak rekordów danych.",
  NOT_FOUND: "Nie znaleziono raportu.",
  ID_COLLISION: "Nie udało się zapisać raportu. Spróbuj ponownie.",
};

const formatter = new Intl.NumberFormat("pl-PL", {
  style: "percent",
  maximumFractionDigits: 1,
});

const formatLabels: Record<Format, string> = {
  NUMBER: "NUMBER",
  DATE: "DATE",
  EMAIL: "EMAIL",
  PHONE: "PHONE",
  TEXT: "TEXT",
  UNKNOWN: "UNKNOWN",
};

function formatNote(format: Format): string | null {
  if (format === "TEXT") {
    return "Brak dominującego formatu spośród NUMBER, DATE, EMAIL i PHONE.";
  }
  if (format === "UNKNOWN") {
    return "Zbyt mała próba niepustych wartości (< 5) do ustalenia formatu.";
  }
  return null;
}

function matchCell(profile: Profile): string {
  if (profile.format === "TEXT" || profile.format === "UNKNOWN") return "—";
  return `${profile.matched}/${profile.total}`;
}

function exceptionCell(profile: Profile): string {
  if (profile.exceptions.length === 0) return "—";
  return profile.exceptions.map((n) => `Rekord ${n}`).join(", ");
}

function subscribeToUrl(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function demoFlagFromUrl() {
  return new URLSearchParams(window.location.search).get("demo") === "1";
}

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

function Table({
  columns,
  rows,
  testId,
}: {
  columns?: string[];
  rows: ReactNode[][];
  testId: string;
}) {
  return (
    <div className="dg-table">
      <table data-testid={testId}>
        {columns ? (
          <thead>
            <tr>
              {columns.map((column) => (
                <th scope="col" key={column}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <th scope="row">{row[0]}</th>
              {row.slice(1).map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function InspectionPage() {
  const wantsDemo = useSyncExternalStore(
    subscribeToUrl,
    demoFlagFromUrl,
    () => false,
  );
  const [file, setFile] = useState<File | null>(null);
  const [manual, setManual] = useState<{
    id: string;
    state: ViewState;
  } | null>(null);
  const pending = useRef(false);

  const id = manual ? manual.id : wantsDemo ? demo.id : "";
  const state: ViewState = manual
    ? manual.state
    : wantsDemo
      ? { status: "success", result: demo }
      : { status: "idle" };

  function setId(next: string) {
    setManual((prev) => ({
      id: next,
      state: prev?.state ?? (wantsDemo ? { status: "success", result: demo } : { status: "idle" }),
    }));
  }

  function setState(next: ViewState | ((current: ViewState) => ViewState)) {
    setManual((prev) => {
      const current = prev?.state ?? (wantsDemo ? { status: "success" as const, result: demo } : { status: "idle" as const });
      const resolved = typeof next === "function" ? next(current) : next;
      const nextId =
        resolved.status === "success"
          ? resolved.result.id
          : (prev?.id ?? (wantsDemo ? demo.id : ""));
      return { id: nextId, state: resolved };
    });
  }

  async function request(url: string, init?: RequestInit) {
    if (pending.current) return;
    pending.current = true;
    setState({ status: "loading" });
    try {
      const http = await fetch(url, { ...init, cache: "no-store" });
      const result = (await http.json()) as InspectionApiResponse;
      if (result.ok === false) {
        const message = errors[result.code] ?? "Nie udało się wykonać operacji.";
        setState({
          status: "error",
          message:
            message + (result.record == null ? "" : ` Rekord ${result.record}.`),
        });
      } else if (
        http.ok &&
        result.ok === true &&
        typeof result.inspection?.id === "string"
      ) {
        setId(result.inspection.id);
        setState({ status: "success", result: result.inspection });
      } else {
        setState({
          status: "error",
          message: "Serwer zwrócił nieprawidłową odpowiedź.",
        });
      }
    } catch {
      setState({
        status: "error",
        message: "Nie udało się odczytać odpowiedzi API inspekcji.",
      });
    } finally {
      pending.current = false;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const body = new FormData();
    body.set("file", file);
    void request("/api/inspections", { method: "POST", body });
  }

  function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = id.trim();
    if (!key) return;
    if (key === demo.id) setState({ status: "success", result: demo });
    else void request("/api/inspections/" + encodeURIComponent(key));
  }

  const busy = state.status === "loading";
  const result = state.status === "success" ? state.result : null;
  const labels = {
    idle: "GOTOWE",
    loading: "PRZETWARZANIE",
    success: "RAPORT GOTOWY",
    error: "BŁĄD",
  };

  return (
    <main className="dg-frame" data-testid="screen-inspection">
      <header className="dg-header">
        <h1>DataGuard | Inspekcja CSV</h1>
        <code>SCREEN_ID: CSV_INSPECTION</code>
      </header>
      <nav className="dg-nav" aria-label="Nawigacja główna">
        <Link href="/">[NAV_01] Start</Link>
        <Link href="/inspection" aria-current="page">
          [NAV_02] Inspekcja CSV
        </Link>
      </nav>
      <div className="dg-workspace">
        <div className="dg-stack">
          <Panel label="SECTION_01 · Wejście CSV" id="csv-input">
            <form onSubmit={submit}>
              <label htmlFor="csv">Wybierz lub upuść plik CSV</label>
              <div
                className="dg-drop"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (!busy) setFile(event.dataTransfer.files[0] ?? null);
                }}
              >
                <input
                  id="csv"
                  data-testid="csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  disabled={busy}
                  onChange={(event) =>
                    setFile(event.target.files?.[0] ?? null)
                  }
                />
              </div>
              <p>{file?.name ?? "UTF-8 · separator przecinek · do 256 KiB"}</p>
              <button
                type="submit"
                data-testid="run-analysis"
                disabled={!file || busy}
              >
                [ACT_01] Uruchom analizę
              </button>
            </form>
            <p>
              <button
                type="button"
                disabled={busy}
                data-testid="sample-issues"
                onClick={() => {
                  setId(demo.id);
                  setState({ status: "success", result: demo });
                }}
              >
                Pokaż przykładowy raport
              </button>
            </p>
          </Panel>
          <Panel label="SECTION_02 · Odczyt raportu" id="lookup">
            <form onSubmit={lookup}>
              <label htmlFor="report-id">ID inspekcji</label>
              <input
                id="report-id"
                data-testid="report-id"
                value={id}
                onChange={(event) => setId(event.target.value)}
              />
              <button
                type="submit"
                disabled={!id.trim() || busy}
                data-testid="open-report"
              >
                [ACT_02] Otwórz raport
              </button>
            </form>
          </Panel>
        </div>
        <div
          data-testid="inspection-result"
          data-state={state.status}
          aria-busy={busy}
        >
          {state.status === "idle" ? (
            <Panel label="Wyniki inspekcji" id="empty-result">
              <p>Wczytaj CSV lub pokaż przykładowy raport.</p>
            </Panel>
          ) : null}
          {busy ? <p role="status">Przetwarzanie…</p> : null}
          {state.status === "error" ? (
            <p
              role="alert"
              data-testid="inspection-error"
              className="dg-error"
            >
              {state.message}
            </p>
          ) : null}
          {result ? (
            <div className="dg-report" data-testid="inspection-report">
              <div className="dg-stack">
                <Panel
                  label="SECTION_03 · Metadane inspekcji"
                  id="inspection-metadata"
                >
                  <Table
                    testId="metadata-table"
                    rows={[
                      ["ID inspekcji", result.id],
                      ["Plik", result.filename],
                      ["Liczba rekordów", result.report.rowCount],
                      [
                        "Czas analizy",
                        new Date(result.createdAt).toLocaleString("pl-PL"),
                      ],
                    ]}
                  />
                  {result.id === demo.id ? <p>Dane demonstracyjne</p> : null}
                </Panel>
                <Panel label="SECTION_04 · Wyniki jakości" id="quality-results">
                  <Table
                    testId="quality-table"
                    columns={[
                      "Metryka",
                      "Wartość",
                      "Licznik / mianownik",
                      "Stan",
                    ]}
                    rows={(
                      [
                        ["Kompletność", result.report.completeness],
                        ["Unikalność klucza", result.report.uniqueness],
                      ] as [string, Metric][]
                    ).map(([label, m]) => [
                      label,
                      m.ratio === null ? "—" : formatter.format(m.ratio),
                      m.numerator + " / " + m.denominator,
                      m.ratio === null
                        ? "Nie można obliczyć"
                        : m.ratio < 1
                          ? "Wykryto odchylenia"
                          : "Bez odchyleń",
                    ])}
                  />
                </Panel>
              </div>
              <Panel label="SECTION_05 · Wykryte problemy" id="quality-issues">
                {result.report.issues.length ? (
                  <div className="dg-issue">
                    <Table
                      testId="issues-table"
                      columns={["Problem", "Kolumna", "Rekordy"]}
                      rows={result.report.issues.map((issue) => [
                        issueNames[issue.code],
                        issue.column,
                        issue.records.join(", ") || "—",
                      ])}
                    />
                  </div>
                ) : (
                  <p>Nie wykryto problemów w sprawdzanych regułach.</p>
                )}
              </Panel>
              <Panel
                wide
                label="SECTION_06 · Zalecenia regułowe"
                id="recommendations"
              >
                {result.recommendations.length ? (
                  <Table
                    testId="recommendations-table"
                    columns={["Problem", "Kolumna", "Zalecenie"]}
                    rows={result.recommendations.map((issue) => [
                      issueNames[issue.code],
                      issue.column,
                      issue.action,
                    ])}
                  />
                ) : (
                  <p>Brak zaleceń dla tego wyniku.</p>
                )}
              </Panel>
              {(() => {
                const analysis = result.report.analysis;
                const hasAnalysisField = Object.prototype.hasOwnProperty.call(
                  result.report,
                  "analysis",
                );
                if (!hasAnalysisField) {
                  return (
                    <Panel
                      wide
                      label="SECTION_07 · Profil kolumn"
                      id="column-profiles"
                    >
                      <p data-testid="profiles-unavailable">
                        Profil kolumn niedostępny dla tego raportu (starszy
                        zapis lub dane demonstracyjne bez analysis).
                      </p>
                    </Panel>
                  );
                }
                const profiles = analysis?.profiles ?? [];
                return (
                  <Panel
                    wide
                    label="SECTION_07 · Profil kolumn"
                    id="column-profiles"
                  >
                    <p>
                      Nagłówek to rekord 1. Numery wyjątków odnoszą się do
                      niepustych rekordów danych (indeks wiersza + 2).
                    </p>
                    {profiles.length > 0 ? (
                      <>
                        <Table
                          testId="profiles-table"
                          columns={[
                            "Kolumna",
                            "Format",
                            "Niepuste",
                            "Dopasowania",
                            "Wyjątki",
                          ]}
                          rows={profiles.map((profile) => [
                            profile.column,
                            formatLabels[profile.format],
                            profile.total,
                            matchCell(profile),
                            exceptionCell(profile),
                          ])}
                        />
                        {profiles.map((profile) => {
                          const note = formatNote(profile.format);
                          if (!note) return null;
                          return (
                            <p key={profile.column}>
                              {profile.column}: {note} Obserwacje:{" "}
                              {profile.total}.
                            </p>
                          );
                        })}
                      </>
                    ) : (
                      <p>
                        Brak kolumn poza kluczem <code>id</code> do
                        profilowania.
                      </p>
                    )}
                  </Panel>
                );
              })()}
            </div>
          ) : null}
        </div>
      </div>
      <footer className="dg-footer">
        <span>DataGuard</span>
        <strong role="status" data-testid="ui-state">
          STATUS: {labels[state.status]}
        </strong>
      </footer>
    </main>
  );
}
