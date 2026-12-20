import { NextResponse } from "next/server";

import type {
  RiskErrorCode,
  RiskListResponse,
  RiskAssessmentResponse,
} from "@/features/risk/contract";
import { MAX_BODY_BYTES } from "@/features/risk/contract";
import { createAssessment } from "@/features/risk/server/create-assessment";
import { resolveCatalogRiskSubject } from "@/features/risk/server/catalog-adapters";
import { getRiskStore } from "@/features/risk/server/risk-store";
import { isUuid } from "@/features/risk/validation";

const STATUS: Record<RiskErrorCode, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  INPUT_TOO_LARGE: 413,
  CAPACITY: 500,
  ID_COLLISION: 500,
  SUBJECT_MISMATCH: 500,
};

function json(body: RiskAssessmentResponse | RiskListResponse, okStatus: number) {
  const status = body.ok ? okStatus : STATUS[body.code];
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** GET /api/risk/assessments?datasetVersionId= */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const filter = url.searchParams.get("datasetVersionId");
  if (filter !== null && filter !== "" && !isUuid(filter)) {
    return json({ ok: false, code: "INVALID_INPUT", field: "datasetVersionId" }, 200);
  }
  const assessments = getRiskStore().list(filter || undefined);
  return json({ ok: true, assessments }, 200);
}

/** POST /api/risk/assessments */
export async function POST(request: Request) {
  const { readBodyLimited } = await import("@/lib/read-limited-body");
  const limited = await readBodyLimited(request, MAX_BODY_BYTES);
  if (!limited.ok) {
    return json({ ok: false, code: "INPUT_TOO_LARGE" }, 201);
  }
  let raw: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(limited.bytes);
    raw = text.trim() === "" ? null : JSON.parse(text);
  } catch {
    return json({ ok: false, code: "INVALID_INPUT", field: "body" }, 201);
  }

  const result = await createAssessment(raw, {
    store: getRiskStore(),
    resolveSubject: resolveCatalogRiskSubject,
  });
  return json(result, 201);
}
