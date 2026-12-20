import { randomUUID } from "node:crypto";

import { createRiskStore, type RiskStore } from "../storage/create-risk-store.ts";

const globalForStore = globalThis as typeof globalThis & {
  __dataguardRiskStore?: RiskStore;
};

export function getRiskStore(): RiskStore {
  globalForStore.__dataguardRiskStore ??= createRiskStore({
    nextId: () => randomUUID(),
    now: () => new Date().toISOString(),
  });
  return globalForStore.__dataguardRiskStore;
}
