import { connection, NextResponse } from "next/server";

import type {
  CatalogErrorCode,
  CatalogListResponse,
  CatalogRegisterResponse,
} from "@/features/catalog/contract";
import { getCatalogStore } from "@/features/catalog/server/catalog-store";
import { registerDataset } from "@/features/catalog/server/register-dataset";
import { MAX_FILE_BYTES } from "@/features/inspection/contract";
import { contentLengthExceeds } from "@/lib/read-limited-body";

const STATUS: Partial<Record<CatalogErrorCode, number>> = {
  INVALID_INPUT: 400,
  FILE_TOO_LARGE: 413,
  INVALID_ENCODING: 422,
  EMPTY_FILE: 422,
  INVALID_HEADER: 422,
  BAD_CSV: 422,
  ROW_WIDTH: 422,
  NO_ROWS: 422,
  NOT_FOUND: 404,
  ID_COLLISION: 500,
  CAPACITY: 500,
};

function reply(body: CatalogRegisterResponse | CatalogListResponse, okStatus: number) {
  const status = body.ok ? okStatus : (STATUS[body.code] ?? 400);
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** GET /api/catalog/datasets — lista zbiorów z latestVersion. */
export async function GET() {
  await connection(); // RAM store — nie snapshot z builda
  const datasets = getCatalogStore().list();
  return reply({ ok: true, datasets }, 200);
}

/** POST /api/catalog/datasets — rejestracja zbioru lub nowej wersji. */
export async function POST(request: Request) {
  if (contentLengthExceeds(request, MAX_FILE_BYTES + 64 * 1024)) {
    return reply({ ok: false, code: "FILE_TOO_LARGE" }, 201);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, code: "INVALID_INPUT", field: "body" }, 201);
  }
  return reply(await registerDataset(form), 201);
}
