"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { evidenceCodes, prompts, type EvidenceNotes } from "@/features/evidence/domain";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type {
  Answer,
  Answers,
  QuestionId,
  RiskAssessment,
  RiskErrorCode,
  RiskSubject,
} from "@/features/risk/contract";
import { ALL_QUESTION_IDS, QUESTIONS, RISK_LEVEL_LABELS } from "@/features/risk/questions";
import "./risk.css";

const defaultAnswers = (): Answers => {
  const a = {} as Answers;
  for (const id of ALL_QUESTION_IDS) a[id as QuestionId] = "UNKNOWN";
  return a;
};

function formatError(body: { code: RiskErrorCode; field?: string }) {
  const map: Partial<Record<RiskErrorCode, string>> = {
    INVALID_INPUT: "Nieprawidłowe dane wejściowe.",
    NOT_FOUND: "Nie znaleziono zasobu.",
    INPUT_TOO_LARGE: "Ciało żądania przekracza 16 KiB.",
    CAPACITY: "Magazyn ocen jest pełny.",
    ID_COLLISION: "Kolizja identyfikatora.",
    SUBJECT_MISMATCH: "Błąd adaptera podmiotu.",
  };
  const base = map[body.code] ?? "Operacja nie powiodła się.";
  return body.field ? `${base} Pole: ${body.field}.` : base;
}

function Panel({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <section className="dg-panel" aria-labelledby={id} data-testid={id}>
      <h2 id={id}>{label}</h2>
      {children}
    </section>
  );
}

export default function RiskPage() {
  const search = useSearchParams();
  const preselect = search.get("datasetVersionId") ?? "";
  const [subjects, setSubjects] = useState<RiskSubject[]>([]);
  const [history, setHistory] = useState<RiskAssessment[]>([]);
  const [datasetVersionId, setDatasetVersionId] = useState(preselect);
  const [intendedUse, setIntendedUse] = useState("");
  const [assessedBy, setAssessedBy] = useState("U-DEMO-01");
  const [notes, setNotes] = useState<EvidenceNotes>({});
  const [answers, setAnswers] = useState<Answers>(defaultAnswers);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [lastAssessmentId, setLastAssessmentId] = useState<string | null>(null);
  const pending = useRef(false);

  const selected = subjects.find((s) => s.datasetVersionId === datasetVersionId) ?? null;

  const loadSubjects = useCallback(async () => {
    const res = await fetch("/api/risk/subjects", { cache: "no-store" });
    const body = await res.json();
    if (body.ok) setSubjects(body.subjects);
  }, []);

  const loadHistory = useCallback(async (versionId: string) => {
    const q = versionId ? `?datasetVersionId=${encodeURIComponent(versionId)}` : "";
    const res = await fetch(`/api/risk/assessments${q}`, { cache: "no-store" });
    const body = await res.json();
    if (body.ok) setHistory(body.assessments);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount fetch
    void loadSubjects().then(() => {
      if (preselect) setDatasetVersionId(preselect);
    });
  }, [loadSubjects, preselect]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- version filter
    void loadHistory(datasetVersionId);
  }, [datasetVersionId, loadHistory]);

  function setAnswer(id: QuestionId, value: Answer) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/risk/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datasetVersionId, intendedUse, assessedBy, answers, notes }),
        cache: "no-store",
      });
      const body = await res.json();
      if (!body.ok) {
        setError(formatError(body));
        return;
      }
      const aid = body.assessment.assessmentId as string;
      setLastAssessmentId(aid);
      await loadHistory(datasetVersionId);
      setOkMsg("Zapisano ocenę. Możesz przejść do wniosku z tą oceną.");
    } catch {
      setError("Nie udało się zapisać oceny.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const appQs = QUESTIONS.filter((q) => q.block === "application");
  const readyQs = QUESTIONS.filter((q) => q.block === "readiness");

  return (
    <main className="dg-frame" data-testid="screen-risk">
      <header className="dg-header">
        <h1>DataGuard | Ocena ryzyka</h1>
        <code>SCREEN_ID: RISK_SCREENING</code>
      </header>
      <nav className="dg-nav" aria-label="Nawigacja główna">
        <Link href="/">[NAV_01] Start</Link>
        <Link href="/inspection">[NAV_02] Inspekcja</Link>
        <Link href="/catalog">[NAV_03] Katalog</Link>
        <Link href="/risk" aria-current="page">
          [NAV_04] Ryzyko
        </Link>
        <Link href="/requests">[NAV_05] Wnioski</Link>
      </nav>

      <div className="dg-note" role="note">
        Aplikacja demonstracyjna (RAM). Ankieta to przesiew produktowy — nie interpretacja prawna AI
        Act/RODO. Wynik zawsze wymaga przeglądu człowieka.
      </div>

      <div className="dg-workspace">
        <div className="dg-stack">
          <Panel label="SECTION_01 · Formularz oceny" id="risk-form">
            <form onSubmit={submit}>
              <label htmlFor="subject">Wersja zbioru (katalog)</label>
              <select
                id="subject"
                data-testid="risk-subject"
                value={datasetVersionId}
                disabled={busy}
                onChange={(ev) => {
                  setDatasetVersionId(ev.target.value);
                  setNotes({});
                }}
                required
              >
                <option value="">— wybierz —</option>
                {subjects.map((s) => (
                  <option key={s.datasetVersionId} value={s.datasetVersionId}>
                    {s.name} · v{s.version} · {s.source} · PDO:{s.personalDataStatus}
                  </option>
                ))}
              </select>

              {selected ? (
                <div className="dg-note" data-testid="risk-subject-meta">
                  <p>
                    UUID wersji: <code>{selected.datasetVersionId}</code>
                  </p>
                  <p>
                    inspectionId: <code>{selected.inspectionId}</code>{" "}
                    <Link href={`/inspection?id=${encodeURIComponent(selected.inspectionId)}`}>
                      [NAV] Raport
                    </Link>
                    {" · "}
                    <Link
                      href={`/requests?datasetVersionId=${encodeURIComponent(selected.datasetVersionId)}`}
                    >
                      [NAV] Wniosek
                    </Link>
                  </p>
                  <p>
                    personalDataStatus (deklaracja właściciela):{" "}
                    <strong>{selected.personalDataStatus}</strong> · source:{" "}
                    <strong>{selected.source}</strong>
                  </p>
                </div>
              ) : null}

              <label htmlFor="intendedUse">Cel zastosowania (intendedUse)</label>
              <textarea
                id="intendedUse"
                required
                maxLength={1000}
                disabled={busy}
                value={intendedUse}
                onChange={(ev) => setIntendedUse(ev.target.value)}
              />

              <label htmlFor="assessedBy">Oceniający (deklarowane ID demo)</label>
              <input
                id="assessedBy"
                required
                maxLength={120}
                disabled={busy}
                value={assessedBy}
                onChange={(ev) => setAssessedBy(ev.target.value)}
              />

              <h3>Zastosowanie</h3>
              {appQs.map((q) => (
                <fieldset key={q.id} className="dg-q" data-testid={`risk-question-${q.id}`}>
                  <legend>{q.labelPl}</legend>
                  {(["YES", "NO", "UNKNOWN"] as Answer[]).map((v) => (
                    <label key={v}>
                      <input
                        type="radio"
                        name={q.id}
                        value={v}
                        checked={answers[q.id] === v}
                        disabled={busy}
                        onChange={() => setAnswer(q.id, v)}
                      />
                      {v === "YES" ? "Tak" : v === "NO" ? "Nie" : "Nie wiem"}
                    </label>
                  ))}
                </fieldset>
              ))}

              <h3>Gotowość dokumentacyjna (deklaracje)</h3>
              <p>
                LEGAL_BASIS i MINIMISATION są NOT_APPLICABLE w wyniku, gdy personalDataStatus wersji
                = NO (deklaracja właściciela, nie ocena prawna).
              </p>
              {readyQs.map((q) => (
                <fieldset key={q.id} className="dg-q" data-testid={`risk-question-${q.id}`}>
                  <legend>{q.labelPl}</legend>
                  {(["YES", "NO", "UNKNOWN"] as Answer[]).map((v) => (
                    <label key={v}>
                      <input
                        type="radio"
                        name={q.id}
                        value={v}
                        checked={answers[q.id] === v}
                        disabled={busy}
                        onChange={() => setAnswer(q.id, v)}
                      />
                      {v === "YES" ? "Tak" : v === "NO" ? "Nie" : "Nie wiem"}
                    </label>
                  ))}
                </fieldset>
              ))}

              <details>
                <summary>Dowody i uzasadnienia (opcjonalnie)</summary>
                <p>Opisz dowody bez danych osobowych. Maksymalnie 500 znaków na punkt.</p>
                {evidenceCodes.map((code) => (
                  <label key={code} style={{ display: "block" }}>
                    {prompts[code]}
                    <textarea
                      maxLength={500}
                      value={notes[code] ?? ""}
                      onChange={(event) => setNotes({ ...notes, [code]: event.target.value })}
                    />
                  </label>
                ))}
              </details>
              <button type="submit" disabled={busy || !datasetVersionId} data-testid="risk-submit">
                [ACT_01] Zapisz ocenę
              </button>
            </form>
            {error ? (
              <p role="alert" className="dg-error">
                {error}
              </p>
            ) : null}
            {okMsg ? (
              <p role="status" data-testid="risk-ok">
                {okMsg}
                {lastAssessmentId && datasetVersionId ? (
                  <>
                    {" "}
                    <Link
                      data-testid="risk-to-request"
                      href={`/requests?datasetVersionId=${encodeURIComponent(datasetVersionId)}&assessmentId=${encodeURIComponent(lastAssessmentId)}`}
                    >
                      [NAV] Utwórz wniosek z tą oceną
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
          </Panel>
        </div>

        <div className="dg-stack">
          <Panel label="SECTION_02 · Historia ocen" id="risk-history">
            {history.length === 0 ? (
              <p>Brak zapisanych ocen dla wybranego filtra w tej instancji.</p>
            ) : (
              <div className="dg-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Czas</th>
                      <th scope="col">Cel</th>
                      <th scope="col">Poziom</th>
                      <th scope="col">Szczegóły</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((a) => (
                      <tr key={a.assessmentId}>
                        <td>{new Date(a.createdAt).toLocaleString("pl-PL")}</td>
                        <td>{a.intendedUse}</td>
                        <td>{RISK_LEVEL_LABELS[a.result.level] ?? a.result.level}</td>
                        <td>
                          <Link href={`/risk/${encodeURIComponent(a.assessmentId)}`}>Otwórz</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <footer className="dg-footer">
        <span>DataGuard · Ryzyko (Sprint 3) · DEMO</span>
        <strong role="status">STATUS: {busy ? "PRZETWARZANIE" : "GOTOWE"}</strong>
      </footer>
    </main>
  );
}
