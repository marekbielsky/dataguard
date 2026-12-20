/**
 * Prosty limit rozmiaru body — Content-Length + odczyt strumienia z limitem.
 * Bez dodatkowej infrastruktury.
 */
export async function readBodyLimited(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; code: "TOO_LARGE" }> {
  const cl = request.headers.get("content-length");
  if (cl !== null && cl !== "") {
    const n = Number(cl);
    if (Number.isFinite(n) && n > maxBytes) return { ok: false, code: "TOO_LARGE" };
  }

  if (!request.body) return { ok: true, bytes: new Uint8Array(0) };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      return { ok: false, code: "TOO_LARGE" };
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return { ok: true, bytes: out };
}

/** Content-Length only (np. przed formData) — gdy brak CL, zwraca ok. */
export function contentLengthExceeds(request: Request, maxBytes: number): boolean {
  const cl = request.headers.get("content-length");
  if (cl === null || cl === "") return false;
  const n = Number(cl);
  return Number.isFinite(n) && n > maxBytes;
}
