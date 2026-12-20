#!/usr/bin/env node
/**
 * Klient HTTP PR #13 — NIE startuje serwera (unika blokady Warp).
 *
 * Terminal 1:
 *   pnpm --filter @dataguard/web build
 *   pnpm --filter @dataguard/web start --hostname 127.0.0.1 --port 3151
 *
 * Terminal 2:
 *   node scripts/run-pr13-http.mjs 3151
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const port = String(process.argv[2] || '3151');
const base = `http://127.0.0.1:${port}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testFile = path.join(
  root,
  'apps/web/src/features/risk/server/http-risk.test.mjs',
);

const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), 15_000);

try {
  const probe = await fetch(`${base}/risk`, { signal: ctrl.signal });
  if (!probe.ok && probe.status === 0) throw new Error('no server');
} catch {
  clearTimeout(timer);
  console.error(`Brak serwera na ${base}. Uruchom next start w osobnym terminalu.`);
  process.exitCode = 2;
  process.exit();
}
clearTimeout(timer);

const child = spawn(
  process.execPath,
  ['--experimental-strip-types', '--test', testFile],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DATAGUARD_HTTP_BASE: base },
  },
);
child.on('exit', (code) => {
  process.exitCode = code === 0 ? 0 : 1;
});
