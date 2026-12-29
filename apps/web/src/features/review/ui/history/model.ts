import type { ReviewState } from "../../domain/index.ts";
export function timeline(state: ReviewState) {
  return {
    decisions: [...state.history].sort((a, b) => a.revision - b.revision),
    remaining: state.status === "PENDING" ? state.remaining : [],
  };
}
