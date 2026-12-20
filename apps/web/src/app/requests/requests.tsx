"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { RequestSubject, UsageRequest } from "@/features/requests/contract";
import "./requests.css";

export default function RequestsPage() {
  const router = useRouter();
  const search = useSearchParams();
  const pre = search.get("datasetVersionId") ?? "";
  const preAssessment = search.get("assessmentId") ?? "";
  const [actorId, setActorId] = useState("U-01");
  const [subjects, setSubjects] = useState<RequestSubject[]>([]);
  const [list, setList] = useState<UsageRequest[]>([]);
  const [datasetVersionId, setDatasetVersionId] = useState(pre);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  const reload = useCallback(async () => {
    const [s, r] = await Promise.all([
      fetch("/api/requests/subjects", { cache: "no-store" }).then((x) => x.json()),
      fetch("/api/requests", { cache: "no-store" }).then((x) => x.json()),
    ]);
    if (s.ok) setSubjects(s.subjects);
    if (r.ok) setList(r.requests);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId, fields: { datasetVersionId } }),
      });
      const body = await res.json();
      if (!body.ok) {
        setError(`${body.code}${body.field ? ` (${body.field})` : ""}`);
        return;
      }
      await reload();
      const q = preAssessment ? `?assessmentId=${encodeURIComponent(preAssessment)}` : "";
      router.push(`/requests/${body.request.requestId}${q}`);
    } catch {
      setError("Błąd sieci");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="dg-frame" data-testid="request-list">
      <header className="dg-header">
        <h1>DataGuard | Wnioski</h1>
        <code>T01–T03 · demo</code>
      </header>
      <nav className="dg-nav" aria-label="Nawigacja główna">
        <Link href="/">[NAV_01] Start</Link>
        <Link href="/inspection">[NAV_02] Inspekcja</Link>
        <Link href="/catalog">[NAV_03] Katalog</Link>
        <Link href="/risk">[NAV_04] Ryzyko</Link>
        <Link href="/requests" aria-current="page">
          [NAV_05] Wnioski
        </Link>
      </nav>
      <div className="dg-note" role="note">
        Aplikacja demonstracyjna (RAM). Wybór aktora to symulacja, nie logowanie. Złożenie ≠
        zatwierdzenie wykorzystania danych.
      </div>
      <div className="dg-workspace">
        <section className="dg-panel" data-testid="request-create">
          <h2>Nowy wniosek roboczy</h2>
          <form onSubmit={create}>
            <label htmlFor="actor">Aktor demo</label>
            <select
              id="actor"
              value={actorId}
              disabled={busy}
              onChange={(e) => setActorId(e.target.value)}
            >
              <option value="U-01">U-01 (wnioskodawca)</option>
              <option value="U-02">U-02 (właściciel A/B — nie własne)</option>
            </select>
            <label htmlFor="ver">Wersja CATALOG</label>
            <select
              id="ver"
              data-testid="request-subject"
              required
              value={datasetVersionId}
              disabled={busy}
              onChange={(e) => setDatasetVersionId(e.target.value)}
            >
              <option value="">— wybierz —</option>
              {subjects.map((s) => (
                <option key={s.datasetVersionId} value={s.datasetVersionId}>
                  {s.name} v{s.version} · owner {s.ownerId} · PDO {s.personalDataStatus}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy || !datasetVersionId}>
              [ACT] Utwórz DRAFT
            </button>
          </form>
          {error ? (
            <p className="dg-error" role="alert">
              {error}
            </p>
          ) : null}
        </section>
        <section className="dg-panel">
          <h2>Lista wniosków</h2>
          {list.length === 0 ? (
            <p>Brak wniosków w tej instancji.</p>
          ) : (
            <div className="dg-table">
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Cel</th>
                    <th>Wersja</th>
                    <th>Rev</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.requestId}>
                      <td>{r.status}</td>
                      <td>{r.fields.intendedUse || "—"}</td>
                      <td>
                        {r.subject.name} v{r.subject.version}
                      </td>
                      <td>{r.revision}</td>
                      <td>
                        <Link href={`/requests/${r.requestId}`}>Otwórz</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <footer className="dg-footer">
        <span>DataGuard · Wnioski</span>
      </footer>
    </main>
  );
}
