import { createCatalogStore, type CatalogStore } from "../catalog/storage/create-catalog-store.ts";
import {
  createInspectionStore,
  type InspectionStore,
} from "../inspection/storage/create-inspection-store.ts";
import { createRiskStore, type RiskStore } from "../risk/storage/create-risk-store.ts";
import { createRequestStore, type RequestStore } from "../requests/storage/create-request-store.ts";

type G = typeof globalThis & {
  __dataguardCatalogStore?: CatalogStore;
  __dataguardInspectionStore?: InspectionStore;
  __dataguardRiskStore?: RiskStore;
  __dataguardRequestStore?: RequestStore;
};

/** Świeże singleton-y produkcyjne — do testów integracyjnych (nie HTTP workerów). */
export function resetDataguardStores(seed = 0): {
  catalog: CatalogStore;
  inspection: InspectionStore;
  risk: RiskStore;
  requests: RequestStore;
} {
  const g = globalThis as G;
  let n = seed;
  const nextId = () => {
    n += 1;
    return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  };
  const now = () => `2026-12-20T12:00:${String(n).padStart(2, "0")}.000Z`;
  g.__dataguardCatalogStore = createCatalogStore({ nextId, now });
  g.__dataguardInspectionStore = createInspectionStore({ nextId, now });
  g.__dataguardRiskStore = createRiskStore({ nextId, now });
  g.__dataguardRequestStore = createRequestStore({ nextId, now });
  return {
    catalog: g.__dataguardCatalogStore,
    inspection: g.__dataguardInspectionStore,
    risk: g.__dataguardRiskStore,
    requests: g.__dataguardRequestStore,
  };
}
