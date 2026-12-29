"use client";
import Decision from "@/features/review/ui/decision";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { UsageRequest } from "@/features/requests/contract";
import type { RiskAssessment as RiskA } from "@/features/risk/contract";
import "../requests.css";

export default function RequestDetail({ requestId }: { requestId: string }) {
  const search = useSearchParams();
  const preAssessment = search.get("assessmentId") ?? "";
  const [req, setReq] = useState<UsageRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actorId, setActorId] = useState("U-01");
  const [busy, setBusy] = useState(false);
  const [assessments, setAssessments] = useState<RiskA[]>([]);
  const [form, setForm] = useState({
    intendedUse: "",
    usageScope: "",
    justification: "",
    riskNotes: "",
    inspectionId: "",
    assessmentId: preAssessment,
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
    const r = body.request as UsageRequest;
    setReq(r);
    setActorId(r.applicantId);
    setForm({
      intendedUse: r.fields.intendedUse,
      usageScope: r.fields.usageScope,
      justification: r.fields.justification,
      riskNotes: r.fields.riskNotes,
      inspectionId: r.fields.inspectionId ?? r.subject.inspectionId ?? "",
      assessmentId: r.fields.assessmentId ?? preAssessment,
    });

    // lista ocen dla tej wersji (bez ręcznego UUID)
    const ar = await fetch(
      `/api/risk/assessments?datasetVersionId=${encodeURIComponent(r.subject.datasetVersionId)}`,
      { cache: "no-store" },
    ).then((x) => x.json());
    if (ar.ok) setAssessments(ar.assessments as RiskA[]);
  }, [requestId, preAssessment]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function formSnapshot() {
    const inspectionId = form.inspectionId.trim() === "" ? null : form.inspectionId.trim();
    const assessmentId = form.assessmentId.trim() === "" ? null : form.assessmentId.trim();
    return {
      intendedUse: form.intendedUse,
      usageScope: form.usageScope,
      justification: form.justification,
      riskNotes: form.riskNotes,
      inspectionId,
      assessmentId,
    };
  }

  function isFormDirty(r: UsageRequest): boolean {
    const snap = formSnapshot();
    return (
      snap.intendedUse !== r.fields.intendedUse ||
      snap.usageScope !== r.fields.usageScope ||
      snap.justification !== r.fields.justification ||
      snap.riskNotes !== r.fields.riskNotes ||
      snap.inspectionId !== r.fields.inspectionId ||
      snap.assessmentId !== r.fields.assessmentId
    );
  }

  /** T02 — zwraca zaktualizowany wniosek albo null przy błędzie. */
  async function saveDraft(current: UsageRequest): Promise<UsageRequest | null> {
    const changes = formSnapshot();
    const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorId,
        expectedRevision: current.revision,
        changes,
      }),
    });
    const body = await res.json();
    if (!body.ok) {
      setError(
        `${body.code}${body.field ? ` (${body.field})` : ""} — odśwież przy REVISION_CONFLICT`,
      );
      await load();
      return null;
    }
    const next = body.request as UsageRequest;
    setReq(next);
    setForm({
      intendedUse: next.fields.intendedUse,
      usageScope: next.fields.usageScope,
      justification: next.fields.justification,
      riskNotes: next.fields.riskNotes,
      inspectionId: next.fields.inspectionId ?? "",
      assessmentId: next.fields.assessmentId ?? "",
    });
    return next;
  }

  async function patch(e: FormEvent) {
    e.preventDefault();
    if (!req || busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveDraft(req);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!req || busy) return;
    setBusy(true);
    setError(null);
    try {
      // BUG: wybór assessment w UI bez T02 nie trafiał do magazynu — T03 brał stary snapshot.
      let current = req;
      if (isFormDirty(current)) {
        const saved = await saveDraft(current);
        if (!saved) return;
        current = saved;
      }
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId, expectedRevision: current.revision }),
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
    <main className="dg-frame" data-testid="request-detail">
      <header className="dg-header">
        <h1>Wniosek</h1>
        <code>{requestId}</code>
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
        Aplikacja demonstracyjna (RAM, aktorzy U-01/U-02). Złożenie wniosku ≠ zatwierdzenie.
      </div>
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
            <h2>Wersja katalogu</h2>
            <p>
              {req.subject.name} v{req.subject.version}
            </p>
            <p>
              owner {req.subject.ownerId} · steward {req.subject.stewardId} · PDO{" "}
              {req.subject.personalDataStatus}
            </p>
            <p>
              <Link
                href={`/catalog/${encodeURIComponent(req.subject.datasetId)}`}
                data-testid="link-catalog"
              >
                [NAV] Katalog
              </Link>{" "}
              {req.subject.inspectionId ? (
                <Link
                  href={`/inspection?id=${encodeURIComponent(req.subject.inspectionId)}`}
                  data-testid="link-inspection"
                >
                  [NAV] Raport inspekcji
                </Link>
              ) : null}{" "}
              <Link
                href={`/risk?datasetVersionId=${encodeURIComponent(req.subject.datasetVersionId)}`}
                data-testid="link-risk"
              >
                [NAV] Ocena ryzyka
              </Link>
            </p>
            {req.riskEvidence ? (
              <p data-testid="request-risk-evidence">
                Podpięta ocena: {req.riskEvidence.level} · {req.riskEvidence.assessmentId}
              </p>
            ) : (
              <p data-testid="request-risk-empty">Brak podpiętej oceny ryzyka.</p>
            )}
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
                  data-testid="field-intendedUse"
                  value={form.intendedUse}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, intendedUse: e.target.value })}
                />
                <label>usageScope</label>
                <textarea
                  data-testid="field-usageScope"
                  value={form.usageScope}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, usageScope: e.target.value })}
                />
                <label>justification</label>
                <textarea
                  data-testid="field-justification"
                  value={form.justification}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, justification: e.target.value })}
                />
                <label>riskNotes</label>
                <textarea
                  data-testid="field-riskNotes"
                  value={form.riskNotes}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, riskNotes: e.target.value })}
                />
                <label data-testid="request-attach-report">Raport inspekcji</label>
                <select
                  data-testid="select-inspection"
                  value={form.inspectionId}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, inspectionId: e.target.value })}
                >
                  <option value="">— brak —</option>
                  {req.subject.inspectionId ? (
                    <option value={req.subject.inspectionId}>
                      Raport wersji ({req.subject.inspectionId.slice(0, 8)}…)
                    </option>
                  ) : null}
                </select>
                <label data-testid="request-attach-assessment">Ocena ryzyka</label>
                <select
                  data-testid="select-assessment"
                  value={form.assessmentId}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, assessmentId: e.target.value })}
                >
                  <option value="">— brak —</option>
                  {assessments.map((a) => (
                    <option key={a.assessmentId} value={a.assessmentId}>
                      {a.result.level} · {a.intendedUse.slice(0, 40)}
                    </option>
                  ))}
                </select>
                <p>
                  Lista ocen pochodzi z katalogu dla tej wersji. Utwórz ocenę na stronie Ryzyko (ten
                  sam intendedUse), potem wybierz ją tutaj.
                </p>
                <button type="submit" data-testid="request-save" disabled={busy}>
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
              <p data-testid="request-submitted-risk">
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
      {req && <Decision key={req.requestId} request={req} />}
    </main>
  );
}
