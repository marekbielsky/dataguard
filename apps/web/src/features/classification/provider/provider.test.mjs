import test from "node:test";
import assert from "node:assert/strict";
import { classifyColumns } from "./index.ts";

const input = [
  { id: "c1", alias: "EMAIL", format: "EMAIL" },
  { id: "c2", alias: "UNKNOWN", format: "TEXT" },
];
const output = [
  { id: "c1", categories: ["PERSONAL"], reason: "Kontakt" },
  { id: "c2", categories: ["UNKNOWN"], reason: "Brak sygnału" },
];
const options = { apiKey: "synthetic", model: "fixture" };
const reply = (columns) =>
  Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ columns }) } }],
  });

test("do transportu trafia wyłącznie zatwierdzona projekcja", async () => {
  let request;
  const result = await classifyColumns(
    input.map((c) => ({
      ...c,
      header: "tajny",
      value: "user@example.org",
      filename: "x.csv",
      description: "tekst",
    })),
    {
      ...options,
      transport: async (url, init) => {
        request = { url, ...init };
        return reply(output);
      },
    },
  );
  assert.deepEqual(result, { status: "COMPLETED", model: "fixture", columns: output });
  assert.equal(request.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(request.method, "POST");
  assert.equal(request.redirect, "error");
  assert.doesNotMatch(request.body, /user@example.org|tajny|x\.csv|synthetic/);
  const body = JSON.parse(request.body);
  assert.deepEqual(body, {
    model: "fixture",
    store: false,
    messages: [
      {
        role: "system",
        content:
          "Klasyfikuj metadane kolumn. Zwróć raz każde id. Wybierz jedną lub więcej kategorii albo wyłącznie UNKNOWN. Uzasadnij po polsku do 240 znaków. Nie podawaj przykładowych wartości.",
      },
      { role: "user", content: JSON.stringify(input) },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "classification",
        strict: true,
        schema: {
          $schema: "http://json-schema.org/draft-07/schema#",
          type: "object",
          additionalProperties: false,
          required: ["columns"],
          properties: {
            columns: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["id", "categories", "reason"],
                properties: {
                  id: { type: "string" },
                  categories: {
                    type: "array",
                    items: {
                      type: "string",
                      enum: ["PERSONAL", "SENSITIVE", "BUSINESS", "UNKNOWN"],
                    },
                  },
                  reason: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
  });
});
test("odrzuć całą niespójną odpowiedź", async () => {
  const [a, b] = output;
  for (const columns of [
    [a],
    [a, a],
    [a, { ...b, id: "c3" }],
    [a, { ...b, reason: " " }],
    ...[[], ["INVALID"], ["BUSINESS", "UNKNOWN"], ["PERSONAL", "PERSONAL"]].map((categories) => [
      { ...a, categories },
      b,
    ]),
  ]) {
    assert.deepEqual(
      await classifyColumns(input, { ...options, transport: async () => reply(columns) }),
      { status: "FAILED", code: "INVALID_RESPONSE" },
    );
  }
});
test("nie wysyłaj bez klucza ani z nieprawidłowym wejściem", async () => {
  let calls = 0;
  const transport = async () => {
    calls++;
    return reply(output);
  };
  assert.deepEqual(await classifyColumns(input, { ...options, apiKey: "", transport }), {
    status: "DISABLED",
  });
  for (const batch of [
    [],
    Array(21).fill(input[0]),
    [input[0], input[0]],
    [{ ...input[0], alias: "user@example.org" }],
    [{ ...input[0], id: "user@example.org" }],
  ]) {
    assert.equal((await classifyColumns(batch, { ...options, transport })).code, "INVALID_INPUT");
  }
  assert.equal(calls, 0);
});
test("429 i timeout bez automatycznych ponowień", async () => {
  let calls = 0;
  const result = await classifyColumns(input, {
    ...options,
    transport: async () => {
      calls++;
      return new Response(null, { status: 429 });
    },
  });
  assert.equal(result.code, "RATE_LIMIT");
  assert.equal(calls, 1);
  const timeout = await classifyColumns(input, {
    ...options,
    timeoutMs: 5,
    transport: async (_, init) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(reply(output)), 500);
        init.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(init.signal.reason);
          },
          { once: true },
        );
      }),
  });
  assert.equal(timeout.code, "TIMEOUT");
});
