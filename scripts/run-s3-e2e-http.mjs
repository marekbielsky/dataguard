#!/usr/bin/env node
/**
 * Build + start Next + E2E HTTP flow S3 + stop.
 *   node scripts/run-s3-e2e-http.mjs [port]
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const port = String(
  process.argv[2] || process.env.DATAGUARD_E2E_PORT || '3160',
);
const skipBuild =
  process.env.DATAGUARD_SKIP_BUILD === '1' ||
  process.env.DATAGUARD_SKIP_BUILD === 'true';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = `http://127.0.0.1:${port}`;
const testFile = path.join(root, 'tests/e2e/sprint3-flow.http.test.mjs');

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, ...(opts.env || {}) },
      shell: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`)),
    );
  });
}

async function waitForServer(timeoutMs = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${base}/`, { signal: AbortSignal.timeout(1500) });
      if (res.status > 0) return;
    } catch {
      /* retry */
    }
    await sleep(400);
  }
  throw new Error(`Serwer nie wstał na ${base}`);
}

let server = null;
try {
  if (skipBuild) {
    console.log('→ build skipped (DATAGUARD_SKIP_BUILD)');
  } else {
    console.log('→ build');
    await run('pnpm', ['--filter', '@dataguard/web', 'build']);
  }
  console.log(`→ start ${base}`);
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
  console.log('→ E2E HTTP');
  await run(process.execPath, ['--experimental-strip-types', '--test', testFile], {
    env: { DATAGUARD_HTTP_BASE: base },
  });
  console.log('E2E S3 HTTP: PASS');
  process.exitCode = 0;
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (server?.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      try {
        server.kill('SIGTERM');
      } catch {
        /* */
      }
    }
    await sleep(600);
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch {
      try {
        server.kill('SIGKILL');
      } catch {
        /* */
      }
    }
  }
}
