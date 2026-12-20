import { connection, NextResponse } from "next/server";
import { createLivePorts } from "@/features/requests/server/live-ports";

/** GET /api/requests/subjects — wersje CATALOG z katalogu (bez DEMO). */
export async function GET() {
  await connection(); // RAM store — nie snapshot z builda
  const subjects = await createLivePorts().listSubjects();
  return NextResponse.json(
    { ok: true, subjects },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
