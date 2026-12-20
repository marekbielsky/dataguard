import { NextResponse } from "next/server";

import type { CatalogVersionResponse } from "@/features/catalog/contract";
import { getCatalogStore } from "@/features/catalog/server/catalog-store";

/** GET /api/catalog/versions/{datasetVersionId} */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ datasetVersionId: string }> },
) {
  const { datasetVersionId } = await params;
  const version = getCatalogStore().getVersion(datasetVersionId);
  const body: CatalogVersionResponse = version
    ? { ok: true, version }
    : { ok: false, code: "NOT_FOUND", field: "datasetVersionId" };

  return NextResponse.json(body, {
    status: version ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
