import { randomUUID } from "node:crypto";

import { createInspectionStore, type InspectionStore } from "../storage/create-inspection-store.ts";

/**
 * CHECK-57: jedna instancja magazynu (CHECK-62) na proces Node.js,
 * współdzielona przez trasy POST i GET.
 *
 * Instancja jest trzymana na `globalThis`, żeby przeładowanie modułów
 * w `next dev` (HMR) nie czyściło zapisanych inspekcji.
 */
const globalForStore = globalThis as typeof globalThis & {
  __dataguardInspectionStore?: InspectionStore;
};

export function getInspectionStore(): InspectionStore {
  globalForStore.__dataguardInspectionStore ??= createInspectionStore({
    nextId: () => randomUUID(),
    now: () => new Date().toISOString(),
  });
  return globalForStore.__dataguardInspectionStore;
}
