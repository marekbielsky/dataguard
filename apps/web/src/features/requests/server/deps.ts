import { randomUUID } from "node:crypto";
import { createLivePorts, resolveDemoActor } from "./live-ports";
import { getRequestStore } from "./request-store";
import type { RequestServiceDeps } from "./service";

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
