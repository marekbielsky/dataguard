import { NextResponse } from "next/server";

import type { RiskAssessmentResponse } from "@/features/risk/contract";
import { getRiskStore } from "@/features/risk/server/risk-store";

/** GET /api/risk/assessments/{assessmentId} */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  const { assessmentId } = await params;
  const assessment = getRiskStore().get(assessmentId);
  const body: RiskAssessmentResponse = assessment
    ? { ok: true, assessment }
    : { ok: false, code: "NOT_FOUND", field: "assessmentId" };

  return NextResponse.json(body, {
    status: assessment ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
