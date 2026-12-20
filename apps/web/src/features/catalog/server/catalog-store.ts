import { randomUUID } from "node:crypto";

import {
  createCatalogStore,
  type CatalogStore,
} from "../storage/create-catalog-store";

const globalForStore = globalThis as typeof globalThis & {
  __dataguardCatalogStore?: CatalogStore;
};

export function getCatalogStore(): CatalogStore {
  globalForStore.__dataguardCatalogStore ??= createCatalogStore({
    nextId: () => randomUUID(),
    now: () => new Date().toISOString(),
  });
  return globalForStore.__dataguardCatalogStore;
}
