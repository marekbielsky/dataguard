import { NextResponse } from "next/server";
import { createDemoPorts } from "@/features/requests/server/demo-ports";

export async function GET() {
  const subjects = await createDemoPorts().listSubjects();
  return NextResponse.json(
    { ok: true, subjects },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
