import { getRequestStore } from "../../requests/server/request-store";
import { createReviews } from "./service";

import { getInspectionStore } from "../../inspection/server/inspection-store";
import { getCatalogStore } from "../../catalog/server/catalog-store";
import { getRiskStore } from "../../risk/server/risk-store";
import { classifications } from "../../classification/service/runtime";
import { approvalChecks } from "../checks";

const checks = approvalChecks({
  version: (id) => getCatalogStore().getVersion(id),
  inspection: (id) => getInspectionStore().get(id),
  risk: (id) => getRiskStore().get(id),
  analysis: (id) => classifications().get(id),
});
const memory = globalThis as typeof globalThis & { __dgReviews?: ReturnType<typeof createReviews> };
export function reviews() {
  return (memory.__dgReviews ??= createReviews((id) => getRequestStore().get(id), checks));
}
