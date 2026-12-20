#!/usr/bin/env node
/**
 * Unit-only discovery: *.test.mjs under apps/web/src, excluding http-*.test.mjs
 * HTTP suites run exclusively via pnpm test:http.
 */
import { spawn } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "apps/web/src");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith(".test.mjs") && !name.startsWith("http-")) out.push(p);
  }
  return out;
}

const files = walk(src).sort();
if (files.length === 0) {
  console.error("No unit test files found");
  process.exit(1);
}
console.log(`→ unit files: ${files.length}`);
const child = spawn(process.execPath, ["--experimental-strip-types", "--test", ...files], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 1));
