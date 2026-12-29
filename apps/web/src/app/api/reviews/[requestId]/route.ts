import { reviews } from "@/features/review/server/runtime";
import { readBodyLimited } from "@/lib/read-limited-body";

type Context = { params: Promise<{ requestId: string }> };
function reply(result: { ok: true } | { ok: false; code: string }) {
  const status = result.ok
    ? 200
    : result.code === "NOT_FOUND"
      ? 404
      : result.code === "FORBIDDEN"
        ? 403
        : result.code === "INVALID_INPUT"
          ? 400
          : 409;
  return Response.json(result, { status, headers: { "Cache-Control": "no-store" } });
}
export async function GET(req: Request, { params }: Context) {
  return reply(
    reviews().inspect((await params).requestId, new URL(req.url).searchParams.get("actorId") ?? ""),
  );
}
export async function POST(req: Request, { params }: Context) {
  const limited = await readBodyLimited(req, 8192);
  if (!limited.ok) return Response.json({ code: "INPUT_TOO_LARGE" }, { status: 413 });
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(limited.bytes));
  } catch {
    return reply({ ok: false, code: "INVALID_INPUT" });
  }
  if (
    !input ||
    typeof input !== "object" ||
    Object.keys(input).some(
      (k) => !["actorId", "action", "reason", "expectedRevision"].includes(k),
    ) ||
    !("actorId" in input) ||
    typeof input.actorId !== "string" ||
    !("action" in input) ||
    (input.action !== "APPROVE" && input.action !== "REJECT") ||
    !("expectedRevision" in input) ||
    typeof input.expectedRevision !== "number" ||
    !Number.isSafeInteger(input.expectedRevision) ||
    !("reason" in input) ||
    typeof input.reason !== "string" ||
    !input.reason.trim() ||
    input.reason.length > 1000
  )
    return reply({ ok: false, code: "INVALID_INPUT" });
  const { actorId, action, reason, expectedRevision } = input;
  return reply(
    reviews().decide((await params).requestId, { actorId, action, reason, expectedRevision }),
  );
}
