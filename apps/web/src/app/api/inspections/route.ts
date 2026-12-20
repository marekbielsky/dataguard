import { NextResponse } from "next/server";

import type { InspectionApiResponse, InspectionErrorCode } from "@/features/inspection/contract";
import { MAX_FILE_BYTES } from "@/features/inspection/contract";
import { runInspection } from "@/features/inspection/server/run-inspection";
import { contentLengthExceeds } from "@/lib/read-limited-body";

/** Kod HTTP dla każdego błędu inspekcji. */
const STATUS: Record<InspectionErrorCode, number> = {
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
};

function reply(body: InspectionApiResponse) {
  return NextResponse.json(body, {
    status: body.ok ? 201 : STATUS[body.code],
    headers: { "Cache-Control": "no-store" },
  });
}

/** POST /api/inspections — multipart/form-data z polem `file` (CSV). */
export async function POST(request: Request) {
  // CL + zapas na pola formularza (256 KiB plik)
  if (contentLengthExceeds(request, MAX_FILE_BYTES + 64 * 1024)) {
    return reply({ ok: false, code: "FILE_TOO_LARGE" });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, code: "INVALID_INPUT" });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return reply({ ok: false, code: "INVALID_INPUT" });
  }

  return reply(await runInspection(file));
}
