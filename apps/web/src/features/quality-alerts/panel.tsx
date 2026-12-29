"use client";
import { useEffect, useState } from "react";
import type { Dashboard } from "../quality-dashboard/metrics";
import { alertFor, thresholds, defaults, storageKey } from "./thresholds";

export function Alerts({ cards, datasetId }: { cards: Dashboard; datasetId: string }) {
  const key = storageKey(datasetId);
  const [values, setValues] = useState<typeof defaults>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setValues(thresholds(localStorage.getItem(key)));
      } catch {
        setValues(defaults);
        setNotice("Pamięć lokalna niedostępna.");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [key]);
  function save(next: typeof defaults) {
    setValues(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setNotice("Zapisano w tej przeglądarce.");
    } catch {
      setNotice("Nie można zapisać ustawień. Zmiany dotyczą tylko tej strony.");
    }
  }
  if (!values) return <p>Wczytywanie progów…</p>;
  return (
    <section className="dg-panel">
      <h2>Alerty i progi jakości</h2>
      <p>Progi demo dotyczą wszystkich wersji tego zbioru w tej przeglądarce.</p>
      {cards.map((card) => {
        const result = alertFor(card, values[card.key]);
        return (
          <div key={card.key}>
            <label>
              {card.label} (%){" "}
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={values[card.key]}
                onChange={(event) => {
                  const value = event.target.valueAsNumber;
                  if (Number.isFinite(value) && event.target.validity.valid)
                    save({ ...values, [card.key]: value });
                }}
              />
            </label>
            <p>
              <strong>{result.message}</strong> {result.advice}
            </p>
          </div>
        );
      })}
      <button type="button" onClick={() => save(defaults)}>
        Przywróć domyślne progi
      </button>
      <p role="status">{notice}</p>
    </section>
  );
}
