#!/usr/bin/env node
/**
 * Build + start @dataguard/web + HTTP A–H (PR #14).
 * Użycie z katalogu root:
 *   node scripts/run-pr14-http.mjs [port]
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const port = String(process.argv[2] || process.env.PORT || '3140');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = `http://127.0.0.1:${port}`;
const testFile = path.join(
  root,
  'apps/web/src/features/inspection/server/http-a-h.test.mjs',
);

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
      shell: process.platform === 'win32',
      ...opts,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} → exit ${code}`));
    });
  });
}

async function waitForServer(timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${base}/inspection`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.status > 0) return;
    } catch {
      // retry
    }
    await sleep(500);
  }
  throw new Error(`Serwer nie wstał na ${base} w ${timeoutMs}ms`);
}

let server = null;
try {
  console.log('→ pnpm --filter @dataguard/web build');
  await run('pnpm', ['--filter', '@dataguard/web', 'build']);

  console.log(`→ start 127.0.0.1:${port}`);
  server = spawn(
    'pnpm',
    ['--filter', '@dataguard/web', 'start', '--hostname', '127.0.0.1', '--port', port],
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT: port },
      shell: process.platform === 'win32',
      detached: process.platform !== 'win32',
    },
  );
  server.stdout.on('data', (c) => process.stdout.write(c));
  server.stderr.on('data', (c) => process.stderr.write(c));

  await waitForServer();
  console.log(`→ HTTP A–H against ${base}`);
  await run(
    process.execPath,
    ['--experimental-strip-types', '--test', testFile],
    { env: { ...process.env, DATAGUARD_HTTP_BASE: base } },
  );
  console.log('HTTP A–H: PASS');
  process.exitCode = 0;
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  if (server && server.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      try {
        server.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    await sleep(800);
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch {
      try {
        server.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
  }
}
