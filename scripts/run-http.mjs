#!/usr/bin/env node
/**
 * pnpm test:http — build + start Next + wszystkie testy HTTP (4 moduły + flow S3) + stop.
 * Env: DATAGUARD_E2E_PORT (default 3170), DATAGUARD_SKIP_BUILD=1
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const port = String(process.argv[2] || process.env.DATAGUARD_E2E_PORT || "3170");
const skipBuild =
  process.env.DATAGUARD_SKIP_BUILD === "1" || process.env.DATAGUARD_SKIP_BUILD === "true";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = `http://127.0.0.1:${port}`;

const testFiles = [
  "apps/web/src/features/inspection/server/http-a-h.test.mjs",
  "apps/web/src/features/catalog/server/http-catalog.test.mjs",
  "apps/web/src/features/risk/server/http-risk.test.mjs",
  "tests/e2e/sprint3-flow.http.test.mjs",
  "tests/http/negatives.http.test.mjs",
].map((f) => path.join(root, f));

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ...(opts.env || {}) },
      shell: process.platform === "win32",
    });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))));
  });
}

async function waitForServer(timeoutMs = 120_000) {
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
  if (skipBuild) console.log("→ build skipped");
  else {
    console.log("→ build");
    await run("pnpm", ["--filter", "@dataguard/web", "build"]);
  }
  console.log(`→ start ${base}`);
  server = spawn(
    "pnpm",
    ["--filter", "@dataguard/web", "start", "--hostname", "127.0.0.1", "--port", port],
    {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PORT: port },
      shell: process.platform === "win32",
      detached: process.platform !== "win32",
    },
  );
  server.stdout.on("data", (c) => process.stdout.write(c));
  server.stderr.on("data", (c) => process.stderr.write(c));
  await waitForServer();
  console.log("→ HTTP tests");
  await run(process.execPath, ["--experimental-strip-types", "--test", ...testFiles], {
    env: { DATAGUARD_HTTP_BASE: base },
  });
  console.log("HTTP suite: PASS");
  process.exitCode = 0;
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (server?.pid) {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      try {
        server.kill("SIGTERM");
      } catch {
        /* */
      }
    }
    await sleep(600);
    try {
      process.kill(-server.pid, "SIGKILL");
    } catch {
      try {
        server.kill("SIGKILL");
      } catch {
        /* */
      }
    }
  }
}
