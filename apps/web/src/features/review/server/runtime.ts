import { getRequestStore } from "../../requests/server/request-store";
import { createReviews, type Gate } from "./service";

const checks: Gate = (_request, state) => (state.remaining.length === 1 ? ["CHECKS_PENDING"] : []);
const memory = globalThis as typeof globalThis & { __dgReviews?: ReturnType<typeof createReviews> };
export function reviews() {
  return (memory.__dgReviews ??= createReviews((id) => getRequestStore().get(id), checks));
}
