import { NextResponse } from "next/server";

import type { RiskSubjectsResponse } from "@/features/risk/contract";
import { listDemoSubjects } from "@/features/risk/server/demo-subjects";

/** GET /api/risk/subjects — w #13 wyłącznie DEMO. */
export async function GET() {
  const body: RiskSubjectsResponse = {
    ok: true,
    subjects: listDemoSubjects(),
  };
  return NextResponse.json(body, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
