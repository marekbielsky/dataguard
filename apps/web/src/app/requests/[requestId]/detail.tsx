"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { UsageRequest } from "@/features/requests/contract";
import "../requests.css";

export default function RequestDetail({ requestId }: { requestId: string }) {
  const [req, setReq] = useState<UsageRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actorId, setActorId] = useState("U-01");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    intendedUse: "",
    usageScope: "",
    justification: "",
    riskNotes: "",
    inspectionId: "",
  });

  const load = useCallback(async () => {
    const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
      cache: "no-store",
    });
    const body = await res.json();
    if (!body.ok) {
      setError(body.code === "NOT_FOUND" ? "Nie znaleziono wniosku." : body.code);
      setReq(null);
      return;
    }
    setReq(body.request);
    setActorId(body.request.applicantId);
    setForm({
      intendedUse: body.request.fields.intendedUse,
      usageScope: body.request.fields.usageScope,
      justification: body.request.fields.justification,
      riskNotes: body.request.fields.riskNotes,
      inspectionId: body.request.fields.inspectionId ?? "",
    });
  }, [requestId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function patch(e: FormEvent) {
    e.preventDefault();
    if (!req || busy) return;
    setBusy(true);
    setError(null);
    try {
      const changes: Record<string, unknown> = {
        intendedUse: form.intendedUse,
        usageScope: form.usageScope,
        justification: form.justification,
        riskNotes: form.riskNotes,
        inspectionId: form.inspectionId.trim() === "" ? null : form.inspectionId.trim(),
        assessmentId: null,
      };
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId, expectedRevision: req.revision, changes }),
      });
      const body = await res.json();
      if (!body.ok) {
        setError(
          `${body.code}${body.field ? ` (${body.field})` : ""} — odśwież przy REVISION_CONFLICT`,
        );
        await load();
        return;
      }
      setReq(body.request);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!req || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId, expectedRevision: req.revision }),
      });
      const body = await res.json();
      if (!body.ok) {
        setError(`${body.code}${body.field ? ` (${body.field})` : ""}`);
        await load();
        return;
      }
      setReq(body.request);
    } finally {
      setBusy(false);
    }
  }

  if (!req && !error) return <p role="status">Ładowanie…</p>;

  return (
    <main className="dg-frame">
      <header className="dg-header">
        <h1>Wniosek</h1>
        <code>{requestId}</code>
      </header>
      <nav className="dg-nav">
        <Link href="/requests">Lista</Link>
        <Link href="/">Start</Link>
      </nav>
      {error ? (
        <p className="dg-error" role="alert">
          {error}
        </p>
      ) : null}
      {req ? (
        <>
          <div className="dg-note" data-testid="request-status">
            Status: <strong>{req.status}</strong> · rev {req.revision} · applicant {req.applicantId}{" "}
            · source {req.subject.source}
            {req.status === "SUBMITTED"
              ? " · Złożony — oczekuje na ocenę człowieka (nie jest zatwierdzeniem)."
              : null}
          </div>
          <section className="dg-panel">
            <h2>Wersja</h2>
            <p>
              {req.subject.name} v{req.subject.version}
            </p>
            <p>
              datasetVersionId: <code>{req.subject.datasetVersionId}</code>
            </p>
            <p>
              owner {req.subject.ownerId} · steward {req.subject.stewardId} · PDO{" "}
              {req.subject.personalDataStatus}
            </p>
            <p>
              inspectionId wersji: <code>{req.subject.inspectionId ?? "null"}</code> (DEMO: fikcyjna
              referencja)
            </p>
          </section>
          {req.status === "DRAFT" ? (
            <section className="dg-panel" data-testid="request-edit">
              <h2>Edycja DRAFT</h2>
              <form onSubmit={patch}>
                <label>Aktor</label>
                <select
                  value={actorId}
                  disabled={busy}
                  onChange={(e) => setActorId(e.target.value)}
                >
                  <option value="U-01">U-01</option>
                  <option value="U-02">U-02</option>
                </select>
                <label>intendedUse</label>
                <textarea
                  value={form.intendedUse}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, intendedUse: e.target.value })}
                />
                <label>usageScope</label>
                <textarea
                  value={form.usageScope}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, usageScope: e.target.value })}
                />
                <label>justification</label>
                <textarea
                  value={form.justification}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, justification: e.target.value })}
                />
                <label>riskNotes</label>
                <textarea
                  value={form.riskNotes}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, riskNotes: e.target.value })}
                />
                <label data-testid="request-attach-report">inspectionId (raport DEMO A/B)</label>
                <input
                  value={form.inspectionId}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, inspectionId: e.target.value })}
                  placeholder="UUID raportu lub puste"
                />
                <p>Ocena ryzyka (#13): dostępna po integracji — assessmentId w DEMO zawsze null.</p>
                <button type="submit" disabled={busy}>
                  Zapisz (T02)
                </button>
              </form>
              <p>
                <button
                  type="button"
                  data-testid="request-submit"
                  disabled={busy}
                  onClick={() => void submit()}
                >
                  Złóż wniosek (T03)
                </button>
              </p>
            </section>
          ) : (
            <section className="dg-panel">
              <h2>Migawka złożenia</h2>
              <p>Cel: {req.submission?.fields.intendedUse}</p>
              <p data-testid="request-review-roles">
                Przewidywane role: {req.submission?.expectedReviewRoles.join(", ")}
              </p>
              <p>
                Ocena ryzyka:{" "}
                {req.submission?.riskEvidence
                  ? req.submission.riskEvidence.level
                  : "Nie dołączono oceny ryzyka"}
              </p>
            </section>
          )}
          <section className="dg-panel" data-testid="request-history">
            <h2>Historia</h2>
            <div className="dg-table">
              <table>
                <thead>
                  <tr>
                    <th>Rev</th>
                    <th>Akcja</th>
                    <th>Czas</th>
                    <th>Opis</th>
                  </tr>
                </thead>
                <tbody>
                  {req.history.map((h) => (
                    <tr key={h.eventId}>
                      <td>{h.revision}</td>
                      <td>{h.action}</td>
                      <td>{new Date(h.occurredAt).toLocaleString("pl-PL")}</td>
                      <td>{h.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}
