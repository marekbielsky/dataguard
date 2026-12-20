import { randomUUID } from "node:crypto";
import { createDemoPorts, resolveDemoActor } from "./demo-ports.ts";
import { getRequestStore } from "./request-store.ts";
import type { RequestServiceDeps } from "./service.ts";

export function getRequestDeps(): RequestServiceDeps {
  return {
    store: getRequestStore(),
    ports: createDemoPorts(),
    resolveActor: resolveDemoActor,
    nextId: () => randomUUID(),
    now: () => new Date().toISOString(),
  };
}
