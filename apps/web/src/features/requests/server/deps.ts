import { randomUUID } from "node:crypto";
import { createLivePorts, resolveDemoActor } from "./live-ports.ts";
import { getRequestStore } from "./request-store.ts";
import type { RequestServiceDeps } from "./service.ts";

/** Composition root produkcyjny S3: realne porty katalogu/inspekcji/risk. */
export function getRequestDeps(): RequestServiceDeps {
  return {
    store: getRequestStore(),
    ports: createLivePorts(),
    resolveActor: resolveDemoActor,
    nextId: () => randomUUID(),
    now: () => new Date().toISOString(),
  };
}
