"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { UsageRequest } from "../../../requests/contract";
import type { ReviewView } from "../../server/service";
import { timeline } from "./model";
import "./print.css";
type Result = { request: UsageRequest; review: ReviewView };
type Failure = { ok: false; code: string };
function failure(code: string) {
  switch (code) {
    case "FORBIDDEN":
      return "Brak dostępu do historii.";
    case "NOT_FOUND":
      return "Brak wniosku. Stan demo mógł zniknąć po restarcie.";
    case "DRAFT":
      return "Wniosek nie został złożony.";
    default:
      return "Nie udało się odczytać historii.";
  }
}
export default function History({ requestId }: { requestId: string }) {
  const id = encodeURIComponent(requestId);
  const [data, setData] = useState<Result>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      const options = { cache: "no-store", signal } as const;
      const result: Failure | { ok: true; request: UsageRequest } = await (
        await fetch("/api/requests/" + id, options)
      ).json();
      if (!result.ok) throw new Error(failure(result.code));
      const { request } = result;
      const review: Failure | ReviewView = await (
        await fetch(
          "/api/reviews/" + id + "?actorId=" + encodeURIComponent(request.applicantId),
          options,
        )
      ).json();
      if (!review.ok) throw new Error(failure(review.code));
      if (!signal.aborted) setData({ request, review });
    }
    read().catch((e: unknown) => {
      if (!signal.aborted) setError(e instanceof Error ? e.message : failure(""));
    });
    return () => controller.abort();
  }, [id]);
  const submission = data?.request.submission;
  const state = data?.review.state;
  const events = state && timeline(state);
  return (
    <main className="review-history">
      <Link href={"/requests/" + id}>Powrót do wniosku</Link>
      <h1>Historia wniosku {requestId}</h1>
      {error ? (
        <p role="alert">{error}</p>
      ) : submission && state && events ? (
        <>
          <h2>
            {submission.subject.name} · wersja {submission.subject.version}
          </h2>
          <p>
            {submission.subject.datasetVersionId} · {submission.fields.intendedUse}
          </p>
          <p>
            Złożono {submission.submittedAt} przez {state.applicantId}
          </p>
          <p>
            Ocena przy złożeniu{" "}
            {submission.riskEvidence ? (
              <Link href={"/risk/" + encodeURIComponent(submission.riskEvidence.assessmentId)}>
                {submission.riskEvidence.assessmentId} · {submission.riskEvidence.level}
              </Link>
            ) : (
              "Brak dołączonej oceny"
            )}
          </p>
          <h2>Decyzje · {state.status}</h2>
          {!events.decisions.length && <p>Brak zapisanych decyzji.</p>}
          <ol>
            {events.decisions.map((item) => (
              <li key={item.revision}>
                <strong>
                  Rewizja {item.revision} · {item.action}
                </strong>
                <p>
                  {item.actorId} · {item.role} · <time>{item.occurredAt}</time>
                </p>
                <p>{item.reason}</p>
              </li>
            ))}
          </ol>
          {events.remaining.length > 0 && <p>Pozostałe etapy: {events.remaining.join(" → ")}</p>}
          <button onClick={() => window.print()}>Drukuj historię</button>
        </>
      ) : (
        <p>Ładowanie historii…</p>
      )}
    </main>
  );
}
