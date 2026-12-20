import { NextResponse } from "next/server";

import type { CatalogDatasetResponse } from "@/features/catalog/contract";
import { getCatalogStore } from "@/features/catalog/server/catalog-store";

/** GET /api/catalog/datasets/{datasetId} */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ datasetId: string }> },
) {
  const { datasetId } = await params;
  const found = getCatalogStore().getDataset(datasetId);
  const body: CatalogDatasetResponse = found
    ? { ok: true, dataset: found.dataset, versions: found.versions }
    : { ok: false, code: "NOT_FOUND", field: "datasetId" };

  return NextResponse.json(body, {
    status: found ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
