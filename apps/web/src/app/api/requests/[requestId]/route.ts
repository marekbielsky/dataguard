import { NextResponse } from "next/server";
import type { RequestErrorCode } from "@/features/requests/contract";
import { MAX_BODY_BYTES } from "@/features/requests/contract";
import { getRequestDeps } from "@/features/requests/server/deps";
import { getRequestStore } from "@/features/requests/server/request-store";
import { patchRequest } from "@/features/requests/server/service";
import { parsePatchBody } from "@/features/requests/validation";

const STATUS: Partial<Record<RequestErrorCode, number>> = {
  INVALID_INPUT: 400,
  INPUT_TOO_LARGE: 413,
  INVALID_ACTOR: 403,
  FORBIDDEN: 403,
  INELIGIBLE_SUBJECT: 403,
  NOT_FOUND: 404,
  REVISION_CONFLICT: 409,
  INVALID_STATE: 409,
  NO_CHANGES: 409,
  REPORT_REQUIRED: 409,
  REPORT_MISMATCH: 409,
  REPORT_UNAVAILABLE: 409,
  RISK_MISMATCH: 409,
  RISK_UNAVAILABLE: 409,
  INCOMPLETE_REQUEST: 409,
  ID_COLLISION: 500,
  CAPACITY: 500,
  SUBJECT_MISMATCH: 500,
  INTERNAL_ERROR: 500,
};

function reply(
  body: Record<string, unknown> & { ok: boolean; code?: RequestErrorCode },
  okStatus: number,
) {
  const status = body.ok ? okStatus : (STATUS[body.code as RequestErrorCode] ?? 400);
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_req: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  const request = getRequestStore().get(requestId);
  if (!request) return reply({ ok: false, code: "NOT_FOUND", field: "requestId" }, 200);
  return reply({ ok: true, request }, 200);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  const { requestId } = await params;
  const { readBodyLimited } = await import("@/lib/read-limited-body");
  const limited = await readBodyLimited(request, MAX_BODY_BYTES);
  if (!limited.ok) return reply({ ok: false, code: "INPUT_TOO_LARGE" }, 200);
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(limited.bytes));
  } catch {
    return reply({ ok: false, code: "INVALID_INPUT", field: "body" }, 200);
  }
  const parsed = parsePatchBody(raw);
  if ("ok" in parsed && parsed.ok === false) return reply(parsed, 200);
  const result = await patchRequest(requestId, parsed as never, getRequestDeps());
  return reply(result, 200);
}
