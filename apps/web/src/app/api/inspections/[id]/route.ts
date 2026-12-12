import { NextResponse } from "next/server";

import type { InspectionApiResponse } from "@/features/inspection/contract";
import { getInspectionStore } from "@/features/inspection/server/inspection-store";

/** GET /api/inspections/{id} — odczyt zapisanej inspekcji. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inspection = getInspectionStore().get(id);

  const body: InspectionApiResponse = inspection
    ? { ok: true, inspection }
    : { ok: false, code: "NOT_FOUND" };

  return NextResponse.json(body, {
    status: inspection ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
