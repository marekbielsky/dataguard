"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { RiskAssessment } from "@/features/risk/contract";
import { RISK_LEVEL_LABELS } from "@/features/risk/questions";
import "../risk.css";

export default function AssessmentDetail({ assessmentId }: { assessmentId: string }) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ok"; assessment: RiskAssessment }
  >({ status: "loading" });

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const res = await fetch(`/api/risk/assessments/${encodeURIComponent(assessmentId)}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!body.ok) {
        setState({
          status: "error",
          message: body.code === "NOT_FOUND" ? "Nie znaleziono oceny." : "Błąd odczytu.",
        });
        return;
      }
      setState({ status: "ok", assessment: body.assessment });
    } catch {
      setState({ status: "error", message: "Nie udało się odczytać oceny." });
    }
  }, [assessmentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount fetch
    void load();
  }, [load]);

  return (
    <main className="dg-frame" data-testid="risk-result">
      <header className="dg-header">
        <h1>DataGuard | Wynik oceny ryzyka</h1>
        <code>{assessmentId}</code>
      </header>
      <nav className="dg-nav" aria-label="Nawigacja">
        <Link href="/">Start</Link>
        <Link href="/risk">Formularz ryzyka</Link>
      </nav>

      {state.status === "loading" ? <p role="status">Ładowanie…</p> : null}
      {state.status === "error" ? (
        <p role="alert" className="dg-error">
          {state.message}
        </p>
      ) : null}

      {state.status === "ok" ? (
        <>
          <div className="dg-note" role="note">
            Źródło subject: <strong>{state.assessment.subject.source}</strong>. To nie jest decyzja
            właściciela, certyfikat zgodności ani wynik AI.{" "}
            <strong>Wymagany przegląd człowieka</strong>
            {state.assessment.result.requiresDpoReview
              ? "; według reguł projektu możliwa opinia IODO (PDO ≠ NO)."
              : "."}
          </div>

          <section className="dg-panel" data-testid="risk-result">
            <h2>Podsumowanie</h2>
            <div className="dg-table">
              <table>
                <tbody>
                  <tr>
                    <th scope="row">Poziom</th>
                    <td>
                      {RISK_LEVEL_LABELS[state.assessment.result.level] ??
                        state.assessment.result.level}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Gotowość</th>
                    <td>{state.assessment.result.readiness}</td>
                  </tr>
                  <tr>
                    <th scope="row">reasonCodes</th>
                    <td>{state.assessment.result.reasonCodes.join(", ")}</td>
                  </tr>
                  <tr>
                    <th scope="row">Cel</th>
                    <td>{state.assessment.intendedUse}</td>
                  </tr>
                  <tr>
                    <th scope="row">Oceniający</th>
                    <td>{state.assessment.assessedBy}</td>
                  </tr>
                  <tr>
                    <th scope="row">Wersja / nazwa</th>
                    <td>
                      {state.assessment.subject.name} · v{state.assessment.subject.version}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">datasetVersionId</th>
                    <td>
                      <code>{state.assessment.subject.datasetVersionId}</code>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">PDO (deklaracja)</th>
                    <td>{state.assessment.subject.personalDataStatus}</td>
                  </tr>
                  <tr>
                    <th scope="row">Ankieta</th>
                    <td>{state.assessment.questionnaireVersion}</td>
                  </tr>
                  <tr>
                    <th scope="row">Czas</th>
                    <td>{new Date(state.assessment.createdAt).toLocaleString("pl-PL")}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              <Link
                href={`/risk?datasetVersionId=${encodeURIComponent(state.assessment.subject.datasetVersionId)}`}
              >
                Nowa niezależna ocena tej wersji
              </Link>
            </p>
          </section>

          <section className="dg-panel">
            <h2>Dowody do weryfikacji przez człowieka</h2>
            {state.assessment.evidence?.escalation && (
              <p role="alert">Zastosowanie wymaga eskalacji.</p>
            )}
            {state.assessment.evidence ? (
              <ul>
                {state.assessment.evidence.points.map((point) => (
                  <li key={point.code}>
                    <strong>
                      {point.code} · {point.status}
                    </strong>{" "}
                    — {point.reason}
                    {point.required && ["GAP", "MISSING"].includes(point.status)
                      ? " Wymaga uzupełnienia."
                      : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Starsza ocena nie zawiera analizy dowodów.</p>
            )}
          </section>
          <section className="dg-panel" data-testid="risk-findings">
            <h2>Kontrole gotowości</h2>
            <div className="dg-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Pytanie</th>
                    <th scope="col">Status</th>
                    <th scope="col">Komunikat</th>
                  </tr>
                </thead>
                <tbody>
                  {state.assessment.result.findings.map((f) => (
                    <tr key={f.questionId}>
                      <th scope="row">{f.questionId}</th>
                      <td>{f.status}</td>
                      <td>{f.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="dg-panel">
            <h2>Odpowiedzi</h2>
            <div className="dg-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Pytanie</th>
                    <th scope="col">Odpowiedź</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(state.assessment.answers).map(([k, v]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      <footer className="dg-footer">
        <span>DataGuard · Wynik ryzyka · DEMO</span>
      </footer>
    </main>
  );
}
