/**
 * HTTP negatywy — 4 moduły (wymaga DATAGUARD_HTTP_BASE).
 */
import test from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.DATAGUARD_HTTP_BASE || "").replace(/\/$/, "");

async function up() {
  if (!BASE) return false;
  try {
    const res = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(2000) });
    return res.status > 0;
  } catch {
    return false;
  }
}

const ready = await up();
const http = ready
  ? test
  : (name, fn) => test(name, { skip: "Brak DATAGUARD_HTTP_BASE / serwer" }, fn);

http("NEG inspection: GET missing → 404", async () => {
  const res = await fetch(`${BASE}/api/inspections/00000000-0000-4000-8000-000000000000`, {
    cache: "no-store",
  });
  const body = await res.json();
  assert.equal(res.status, 404);
  assert.equal(body.ok, false);
  assert.equal(body.code, "NOT_FOUND");
});

http("NEG catalog: GET missing dataset → 404", async () => {
  const res = await fetch(`${BASE}/api/catalog/datasets/nie-ma`, { cache: "no-store" });
  const body = await res.json();
  assert.equal(res.status, 404);
  assert.equal(body.ok, false);
});

http("NEG risk: POST invalid uuid → 400", async () => {
  const answers = {
    PROHIBITED_SIGNAL: "NO",
    HIGH_RISK_CONTEXT: "NO",
    SAFETY_COMPONENT: "NO",
    MATERIAL_IMPACT: "NO",
    REPRESENTATIVENESS: "YES",
    BIAS_REVIEW: "YES",
    DOCUMENTATION: "YES",
    HUMAN_OVERSIGHT: "YES",
    LEGAL_BASIS: "YES",
    MINIMISATION: "YES",
  };
  const res = await fetch(`${BASE}/api/risk/assessments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      datasetVersionId: "not-uuid",
      intendedUse: "x",
      assessedBy: "U-01",
      answers,
    }),
    cache: "no-store",
  });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.ok, false);
});

http("NEG requests: invalid actor → 400", async () => {
  const res = await fetch(`${BASE}/api/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      actorId: "U-99",
      fields: { datasetVersionId: "00000000-0000-4000-8000-000000000001" },
    }),
    cache: "no-store",
  });
  const body = await res.json();
  assert.ok(res.status === 400 || res.status === 403 || res.status === 404);
  assert.equal(body.ok, false);
});

http("NEG risk subjects list is array (dynamic RAM)", async () => {
  const res = await fetch(`${BASE}/api/risk/subjects`, { cache: "no-store" });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.ok(Array.isArray(body.subjects));
});
