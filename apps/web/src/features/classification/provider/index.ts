import { env } from "node:process";
import { z } from "zod";

export const aliases = [
  "EMAIL",
  "PHONE",
  "NAME",
  "ADDRESS",
  "ID",
  "DATE",
  "AMOUNT",
  "STATUS",
  "UNKNOWN",
] as const;
const formats = ["NUMBER", "DATE", "EMAIL", "PHONE", "TEXT", "UNKNOWN"] as const;
const id = z.string().regex(/^c(?:[1-9]|1\d|20)$/);
const inputSchema = z
  .array(z.object({ id, alias: z.enum(aliases), format: z.enum(formats) }))
  .min(1)
  .max(20);
export type ColumnInput = z.infer<typeof inputSchema>[number];

const category = z.enum(["PERSONAL", "SENSITIVE", "BUSINESS", "UNKNOWN"]);
const resultSchema = z.strictObject({
  columns: z.array(
    z.strictObject({
      id: z.string(),
      categories: z.array(category),
      reason: z.string(),
    }),
  ),
});
const envelope = z.object({
  choices: z.tuple([
    z.object({
      finish_reason: z.literal("stop"),
      message: z.object({ content: z.string(), refusal: z.null().optional() }),
    }),
  ]),
});
export type Suggestion = z.infer<typeof resultSchema>["columns"][number];
type Result =
  | { status: "COMPLETED"; model: string; columns: Suggestion[] }
  | { status: "DISABLED" }
  | {
      status: "FAILED";
      code: "INVALID_INPUT" | "INVALID_RESPONSE" | "TIMEOUT" | "RATE_LIMIT" | "UNAVAILABLE";
    };
type Options = { apiKey?: string; model?: string; transport?: typeof fetch; timeoutMs?: number };

function validColumns(columns: Suggestion[], ids: Set<string>) {
  return (
    columns.length === ids.size &&
    columns.every(
      ({ id, categories, reason }) =>
        ids.delete(id) &&
        categories.length > 0 &&
        new Set(categories).size === categories.length &&
        (!categories.includes("UNKNOWN") || categories.length === 1) &&
        reason.trim().length > 0 &&
        reason.length <= 240,
    )
  );
}

export async function classifyColumns(
  input: readonly ColumnInput[],
  options: Options = {},
): Promise<Result> {
  const key = (options.apiKey ?? env.OPENAI_API_KEY)?.trim();
  const model = (options.model ?? env.OPENAI_MODEL)?.trim();
  if (!key || !model) return { status: "DISABLED" };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { status: "FAILED", code: "INVALID_INPUT" };
  const ids = new Set(parsed.data.map((column) => column.id));
  if (ids.size !== parsed.data.length) return { status: "FAILED", code: "INVALID_INPUT" };
  const signal = AbortSignal.timeout(options.timeoutMs ?? 10000);
  const transport = options.transport ?? fetch;
  let response: Response;
  try {
    response = await transport("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal,
      redirect: "error",
      cache: "no-store",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        store: false,
        messages: [
          {
            role: "system",
            content:
              "Klasyfikuj metadane kolumn. Zwróć raz każde id. Wybierz jedną lub więcej kategorii albo wyłącznie UNKNOWN. Uzasadnij po polsku do 240 znaków. Nie podawaj przykładowych wartości.",
          },
          { role: "user", content: JSON.stringify(parsed.data) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "classification",
            strict: true,
            schema: z.toJSONSchema(resultSchema, { target: "draft-7" }),
          },
        },
      }),
    });
  } catch {
    return { status: "FAILED", code: signal.aborted ? "TIMEOUT" : "UNAVAILABLE" };
  }
  if (!response.ok)
    return { status: "FAILED", code: response.status === 429 ? "RATE_LIMIT" : "UNAVAILABLE" };
  try {
    const reply = envelope.parse(await response.json());
    const result = resultSchema.parse(JSON.parse(reply.choices[0].message.content));
    if (validColumns(result.columns, ids))
      return { status: "COMPLETED", model, columns: result.columns };
  } catch {
    if (signal.aborted) return { status: "FAILED", code: "TIMEOUT" };
  }
  return { status: "FAILED", code: "INVALID_RESPONSE" };
}
