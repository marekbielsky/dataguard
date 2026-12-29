import type { UsageRequest } from "../../requests/contract.ts";
import {
  eligible,
  nextReview,
  startReview,
  type Action,
  type ReviewState,
  type Stage,
} from "../domain/index.ts";

export type Gate = (request: UsageRequest, state: ReviewState) => string[];
const actors: Record<string, Stage> = {
  "U-02": "OWNER",
  "U-03": "DATA_STEWARD",
  "U-04": "COMPLIANCE_OFFICER",
  "U-05": "DPO",
};
export type Command = { actorId: string; action: Action; reason: string; expectedRevision: number };
export function createReviews(
  load: (id: string) => UsageRequest | null,
  check: Gate,
  now = () => new Date().toISOString(),
  limit = 200,
) {
  const records = new Map<string, ReviewState>();
  function inspect(id: string, actorId: string) {
    const request = load(id);
    if (!request || request.requestId !== id) return { ok: false, code: "NOT_FOUND" } as const;
    if (!Object.hasOwn(actors, actorId) && actorId !== request.applicantId)
      return { ok: false, code: "FORBIDDEN" } as const;
    if (request.status !== "SUBMITTED" || !request.submission)
      return { ok: false, code: "DRAFT" } as const;
    const state =
      records.get(id) ?? startReview(id, request.applicantId, request.submission.subject);
    const role = Object.hasOwn(actors, actorId) ? actors[actorId] : null;
    const blockers = state.status === "PENDING" ? check(request, state) : [];
    const actions: Action[] = [];
    if (role && eligible(state, actorId, role)) {
      if (!blockers.length) actions.push("APPROVE");
      actions.push("REJECT");
    }
    return {
      ok: true,
      state: structuredClone(state),
      role,
      actors: Object.keys(actors),
      actions,
      blockers,
    } as const;
  }
  function decide(id: string, input: Command) {
    const view = inspect(id, input.actorId);
    if (!view.ok) return view;
    if (!view.role) return { ok: false, code: "FORBIDDEN" } as const;
    const next = nextReview(view.state, {
      ...input,
      role: view.role,
      requestId: id,
      occurredAt: now(),
    });
    if (!next.ok) return next;
    if (input.action === "APPROVE" && view.blockers.length)
      return { ok: false, code: "BLOCKED", blockers: view.blockers } as const;
    if (!records.has(id) && records.size >= limit) return { ok: false, code: "CAPACITY" } as const;
    // Kontrola i zapis są synchroniczne w obrębie jednego procesu.
    records.set(id, next.state);
    return inspect(id, input.actorId);
  }
  return { inspect, decide };
}
export type ReviewView = Extract<
  ReturnType<ReturnType<typeof createReviews>["inspect"]>,
  { ok: true }
>;
