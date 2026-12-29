import { classifications } from "@/features/classification/service/runtime";
import { localOperator, type Analysis } from "@/features/classification/service";

type Context = { params: Promise<{ versionId: string }> };
function reply(value: Analysis | null) {
  return Response.json(value ?? { code: "NOT_FOUND" }, {
    status: !value ? 404 : value.status === "PROCESSING" ? 202 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
export async function GET(_req: Request, { params }: Context) {
  return reply(classifications().get((await params).versionId));
}
export async function POST(request: Request, { params }: Context) {
  if (request.body !== null) return Response.json({ code: "INVALID_INPUT" }, { status: 400 });
  const { versionId } = await params;
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.DATAGUARD_LOCAL_AI !== "1" ||
    process.env.CI
  )
    return reply(await classifications().start(versionId, false));
  if (!localOperator(request)) return Response.json({ code: "FORBIDDEN" }, { status: 403 });
  return reply(await classifications().start(versionId, true));
}
