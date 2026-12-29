"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { UsageRequest } from "../../../requests/contract";
import type { ReviewView } from "../../server/service";
import { messages, options } from "./model";
export default function Decision({ request }: { request: UsageRequest }) {
  const [actor, setActor] = useState("U-02");
  const [view, setView] = useState<ReviewView>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  const submission = request.submission;
  const id = encodeURIComponent(request.requestId);
  const url = "/api/reviews/" + id;
  useEffect(() => {
    if (!submission) return;
    const controller = new AbortController();
    const { signal } = controller;
    fetch(url + "?actorId=" + encodeURIComponent(actor), { signal, cache: "no-store" })
      .then((r) => r.json())
      .then((value: ReviewView | { ok: false; code: string }) => {
        if (signal.aborted) return;
        if (value.ok) setView(value);
        else setError(messages[value.code] ?? value.code);
      })
      .catch(() => {
        if (!signal.aborted) setError("Nie udało się odczytać decyzji.");
      });
    return () => controller.abort();
  }, [submission, url, actor, refresh]);
  function reset() {
    setView(undefined);
    setError("");
    reload((n) => n + 1);
  }
  if (!submission) return <p>{messages.DRAFT}</p>;
  const evidence = submission.riskEvidence;
  return (
    <section>
      <h2>Rozpatrywanie wniosku</h2>
      <p>
        {submission.fields.intendedUse} · wersja {submission.subject.version}
      </p>
      {evidence && (
        <Link href={"/risk/" + encodeURIComponent(evidence.assessmentId)}>Ocena ryzyka</Link>
      )}{" "}
      <Link href={"/reviews/" + id + "/history"}>Historia decyzji</Link>
      <p role="status">{notice}</p>
      {error ? (
        <p role="alert">
          {error} <button onClick={reset}>Odśwież</button>
        </p>
      ) : !view ? (
        <p>Ładowanie decyzji…</p>
      ) : (
        <>
          <p>
            Wynik {view.state.status} · etap {view.state.remaining[0] ?? "zakończono"} · rola{" "}
            {view.role}
          </p>
          <label>
            Aktor demo{" "}
            <select
              disabled={busy}
              value={actor}
              onChange={(e) => {
                setActor(e.target.value);
                setNotice("");
                reset();
              }}
            >
              {view.actors.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          {view.blockers.map((code) => (
            <p key={code}>{messages[code] ?? code}</p>
          ))}
          {options(view).length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
                const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
                if (!reason) {
                  setNotice("Wpisz uzasadnienie.");
                  return;
                }
                if (
                  busy ||
                  !action ||
                  !window.confirm(action === "APPROVE" ? "Zatwierdzić etap?" : "Odrzucić wniosek?")
                )
                  return;
                setBusy(true);
                try {
                  const response = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action,
                      actorId: actor,
                      reason,
                      expectedRevision: view.state.revision,
                    }),
                  });
                  setNotice(
                    response.ok
                      ? "Zapisano decyzję."
                      : response.status === 409
                        ? "Konflikt. Sprawdź aktualny stan i zdecyduj ponownie."
                        : "Nie zapisano decyzji.",
                  );
                } catch {
                  setNotice("Nie potwierdzono zapisu. Sprawdź historię.");
                } finally {
                  reset();
                  setBusy(false);
                }
              }}
            >
              <label>
                Uzasadnienie <textarea name="reason" required maxLength={1000} disabled={busy} />
              </label>
              {options(view).map((a) => (
                <button key={a} value={a} disabled={busy}>
                  {a === "APPROVE" ? "Zatwierdź" : "Odrzuć"}
                </button>
              ))}
            </form>
          )}
        </>
      )}
    </section>
  );
}
