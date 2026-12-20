import { randomUUID } from "node:crypto";
import { createRequestStore, type RequestStore } from "../storage/create-request-store.ts";

const g = globalThis as typeof globalThis & { __dataguardRequestStore?: RequestStore };

export function getRequestStore(): RequestStore {
  g.__dataguardRequestStore ??= createRequestStore({
    nextId: () => randomUUID(),
    now: () => new Date().toISOString(),
  });
  return g.__dataguardRequestStore;
}
