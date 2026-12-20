import { connection, NextResponse } from "next/server";
import type { RiskSubjectsResponse } from "@/features/risk/contract";
import { listCatalogRiskSubjects } from "@/features/risk/server/catalog-adapters";

/** GET /api/risk/subjects — rzeczywiste wersje katalogu (pusta lista = pusty stan). */
export async function GET() {
  await connection(); // RAM store — nie snapshot z builda
  const body: RiskSubjectsResponse = {
    ok: true,
    subjects: listCatalogRiskSubjects(),
  };
  return NextResponse.json(body, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
