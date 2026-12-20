import { NextResponse } from "next/server";
import type { RequestErrorCode } from "@/features/requests/contract";
import { MAX_BODY_BYTES } from "@/features/requests/contract";
import { getRequestDeps } from "@/features/requests/server/deps";
import { createRequest } from "@/features/requests/server/service";
import { getRequestStore } from "@/features/requests/server/request-store";
import { isUuid, parseCreateBody, parseStatusFilter } from "@/features/requests/validation";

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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const statusF = parseStatusFilter(url.searchParams.get("status"));
  if (statusF && typeof statusF === "object" && "ok" in statusF) return reply(statusF, 200);
  const dv = url.searchParams.get("datasetVersionId");
  if (dv && !isUuid(dv)) {
    return reply({ ok: false, code: "INVALID_INPUT", field: "datasetVersionId" } as never, 200);
  }
  const requests = getRequestStore().list({
    status: statusF || undefined,
    datasetVersionId: dv || undefined,
  });
  return reply({ ok: true, requests }, 200);
}

export async function POST(request: Request) {
  const { readBodyLimited } = await import("@/lib/read-limited-body");
  const limited = await readBodyLimited(request, MAX_BODY_BYTES);
  if (!limited.ok) return reply({ ok: false, code: "INPUT_TOO_LARGE" }, 201);
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(limited.bytes));
  } catch {
    return reply({ ok: false, code: "INVALID_INPUT", field: "body" }, 201);
  }
  const parsed = parseCreateBody(raw);
  if ("ok" in parsed && parsed.ok === false) return reply(parsed, 201);
  const result = await createRequest(parsed as never, getRequestDeps());
  return reply(result, 201);
}
