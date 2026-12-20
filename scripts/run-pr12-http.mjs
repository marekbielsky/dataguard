#!/usr/bin/env node
/** Klient HTTP PR #12 — NIE startuje serwera. Port np. 3152. */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const port = String(process.argv[2] || "3152");
const base = `http://127.0.0.1:${port}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

try {
  const r = await fetch(`${base}/requests`, { signal: AbortSignal.timeout(5000) });
  if (!r) throw new Error("down");
} catch {
  console.error(`Brak serwera na ${base}`);
  process.exitCode = 2;
  process.exit();
}

console.log(
  "HTTP PR12: serwer dostępny — użyj ręcznych curl/scenariuszy A–D lub rozszerz ten skrypt.",
);
process.exitCode = 0;
