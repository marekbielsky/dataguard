import type { RequestSubject, ReviewRole } from "../../requests/contract.ts";

export type Stage = "OWNER" | ReviewRole;
export type Action = "APPROVE" | "REJECT";
type Decision = {
  revision: number;
  actorId: string;
  role: Stage;
  action: Action;
  reason: string;
  occurredAt: string;
};
export type ReviewState = {
  requestId: string;
  applicantId: string;
  ownerId: string;
  stewardId: string;
  revision: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  remaining: readonly Stage[];
  history: readonly Decision[];
};
export type DecisionInput = Omit<Decision, "revision"> & {
  requestId: string;
  expectedRevision: number;
};
export function startReview(
  requestId: string,
  applicantId: string,
  subject: RequestSubject,
): ReviewState {
  const remaining: Stage[] = ["OWNER", "DATA_STEWARD", "COMPLIANCE_OFFICER"];
  if (subject.personalDataStatus !== "NO") remaining.push("DPO");
  return {
    requestId,
    applicantId,
    ownerId: subject.ownerId,
    stewardId: subject.stewardId,
    revision: 0,
    status: "PENDING",
    remaining,
    history: [],
  };
}
export function eligible(state: ReviewState, actorId: string, role: Stage) {
  if (!actorId.trim() || actorId === state.applicantId || state.remaining[0] !== role) return false;
  if (role === "OWNER") return actorId === state.ownerId;
  if (role === "DATA_STEWARD") return actorId === state.stewardId;
  return role === "COMPLIANCE_OFFICER" || role === "DPO";
}

type Result =
  | { ok: true; state: ReviewState }
  | {
      ok: false;
      code:
        | "INVALID_REQUEST"
        | "STALE_REVISION"
        | "FINAL"
        | "WRONG_STAGE"
        | "FORBIDDEN"
        | "INVALID_DECISION";
    };
export function nextReview(state: ReviewState, input: DecisionInput): Result {
  if (input.requestId !== state.requestId) return { ok: false, code: "INVALID_REQUEST" };
  if (input.expectedRevision !== state.revision) return { ok: false, code: "STALE_REVISION" };
  if (state.status !== "PENDING") return { ok: false, code: "FINAL" };
  const { actorId, role, action, occurredAt } = input;
  if (role !== state.remaining[0]) return { ok: false, code: "WRONG_STAGE" };
  if (!eligible(state, actorId, role)) return { ok: false, code: "FORBIDDEN" };
  const reason = input.reason.trim();
  if (
    !reason ||
    !Number.isFinite(Date.parse(occurredAt)) ||
    (action !== "APPROVE" && action !== "REJECT")
  )
    return { ok: false, code: "INVALID_DECISION" };
  const revision = state.revision + 1;
  const remaining = action === "REJECT" ? [] : state.remaining.slice(1);
  const decision = { revision, actorId, role, action, reason, occurredAt };
  return {
    ok: true,
    state: {
      ...state,
      revision,
      remaining,
      status: action === "REJECT" ? "REJECTED" : remaining.length ? "PENDING" : "APPROVED",
      history: [...state.history, decision],
    },
  };
}
