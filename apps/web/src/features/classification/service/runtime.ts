import { getInspectionStore } from "../../inspection/server/inspection-store";
import { getCatalogStore } from "../../catalog/server/catalog-store";
import { classifyColumns } from "../provider";
import { createService } from "./index";

const state = globalThis as typeof globalThis & {
  __dgClassification?: ReturnType<typeof createService>;
};
export function classifications() {
  return (state.__dgClassification ??= createService({
    version: (id) => getCatalogStore().getVersion(id),
    inspection: (id) => getInspectionStore().get(id),
    classify: classifyColumns,
  }));
}
