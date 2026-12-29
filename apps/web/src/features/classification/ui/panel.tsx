"use client";
import { useEffect, useRef, useState } from "react";
import type { CatalogVersion } from "../../catalog/contract";
import { PrivacyNotice } from "../../privacy-signals/notice";
import type { Analysis } from "../service";
import { loadAnalysis } from "./client";

export function ClassificationPanel({ version }: { version: CatalogVersion }) {
  const id = version.datasetVersionId;
  const [result, setResult] = useState<Analysis>();
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController | null>(null);
  async function load(versionId: string, method: "POST" | "GET") {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setFailed(false);
    try {
      const next = await loadAnalysis(versionId, method, request.signal);
      if (!request.signal.aborted) setResult(next);
    } catch {
      if (!request.signal.aborted) setFailed(true);
    } finally {
      if (controller.current === request) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(id, "GET"), 0);
    return () => {
      clearTimeout(timer);
      controller.current?.abort();
      controller.current = null;
    };
  }, [id]);
  const current = result?.datasetVersionId === id ? result : undefined;
  const columns = current?.status === "COMPLETED" ? current.columns : undefined;
  return (
    <>
      <section className="dg-panel" aria-label="Klasyfikacja kolumn">
        <h2>Klasyfikacja AI</h2>
        <p>
          Do OpenAI trafią wyłącznie numery kolumn, aliasy ze słownika i formaty. Bez wartości, nazw
          plików i oryginalnych nagłówków.
        </p>
        <p role="status">
          {busy ? "Wczytywanie…" : failed ? "Analiza niedostępna." : current?.status}
        </p>
        {current?.status === "DISABLED" && <p>Operator nie włączył integracji lokalnej.</p>}
        {current?.status === "FAILED" && (
          <p role="alert">
            {current.code === "REPORT_MISSING"
              ? "Brak raportu inspekcji. Zarejestruj nową wersję."
              : "Nie udało się przeprowadzić analizy. " + current.code}
          </p>
        )}
        {columns ? (
          <>
            <p>Sugestie wymagają weryfikacji. Aby poprawić deklarację, zarejestruj nową wersję.</p>
            <ul>
              {columns.map((c) => (
                <li key={c.id}>
                  <strong>
                    {version.headers[Number(c.id.slice(1)) - 1]} · {c.id}
                  </strong>{" "}
                  — {c.categories.join(", ")} · {c.reason}
                </li>
              ))}
            </ul>
          </>
        ) : current?.status === "PROCESSING" || failed ? (
          <button type="button" disabled={busy} onClick={() => void load(id, "GET")}>
            Odśwież wynik
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm("Czy wysłać opisane metadane do OpenAI? Operacja może być płatna.")
              )
                void load(id, "POST");
            }}
          >
            Uruchom klasyfikację
          </button>
        )}
      </section>
      <PrivacyNotice version={version} columns={columns} />
    </>
  );
}
