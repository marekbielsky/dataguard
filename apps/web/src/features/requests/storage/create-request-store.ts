import type {
  RequestEvent,
  RequestFields,
  RequestRiskEvidence,
  RequestSubject,
  ReviewRole,
  UsageRequest,
} from "../contract.ts";

function copySubject(s: RequestSubject): RequestSubject {
  return { ...s };
}
function copyFields(f: RequestFields): RequestFields {
  return { ...f };
}
function copyRisk(r: RequestRiskEvidence | null): RequestRiskEvidence | null {
  return r ? { ...r, humanReviewRequired: true } : null;
}
function copyEvent(e: RequestEvent): RequestEvent {
  return { ...e, changedFields: [...e.changedFields] };
}
function copyRequest(r: UsageRequest): UsageRequest {
  return {
    requestId: r.requestId,
    applicantId: r.applicantId,
    status: r.status,
    revision: r.revision,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    fields: copyFields(r.fields),
    subject: copySubject(r.subject),
    riskEvidence: copyRisk(r.riskEvidence),
    submission: r.submission
      ? {
          submittedAt: r.submission.submittedAt,
          subject: copySubject(r.submission.subject),
          fields: copyFields(r.submission.fields),
          riskEvidence: copyRisk(r.submission.riskEvidence),
          expectedReviewRoles: [...r.submission.expectedReviewRoles] as ReviewRole[],
        }
      : null,
    history: r.history.map(copyEvent),
  };
}

export type RequestStoreOptions = {
  nextId: () => string;
  now: () => string;
  maxRequests?: number;
  maxEvents?: number;
};

export type RequestStore = {
  saveNew(
    request: UsageRequest,
  ): { ok: true; request: UsageRequest } | { ok: false; code: "CAPACITY" | "ID_COLLISION" };
  updateIf(
    requestId: string,
    expectedRevision: number,
    mutator: (
      current: UsageRequest,
      ctx: { nextId: () => string; now: () => string },
    ) => { ok: true; next: UsageRequest } | { ok: false; code: string; field?: string },
  ): { ok: true; request: UsageRequest } | { ok: false; code: string; field?: string };
  get(requestId: string): UsageRequest | null;
  list(filter?: { status?: "DRAFT" | "SUBMITTED"; datasetVersionId?: string }): UsageRequest[];
};

function hasUniqueEventIds(history: UsageRequest["history"]): boolean {
  const seen = new Set<string>();
  for (const e of history) {
    if (seen.has(e.eventId)) return false;
    seen.add(e.eventId);
  }
  return true;
}

export function createRequestStore({
  nextId,
  now,
  maxRequests = 200,
  maxEvents = 100,
}: RequestStoreOptions): RequestStore {
  const byId = new Map<string, UsageRequest>();
  const order: string[] = [];

  return {
    saveNew(request) {
      if (byId.size >= maxRequests) return { ok: false, code: "CAPACITY" };
      if (byId.has(request.requestId)) return { ok: false, code: "ID_COLLISION" };
      if (request.history.length > maxEvents) return { ok: false, code: "CAPACITY" };
      if (!hasUniqueEventIds(request.history)) return { ok: false, code: "ID_COLLISION" };
      const stored = copyRequest(request);
      byId.set(stored.requestId, stored);
      order.push(stored.requestId);
      return { ok: true, request: copyRequest(stored) };
    },

    updateIf(requestId, expectedRevision, mutator) {
      const current = byId.get(requestId);
      if (!current) return { ok: false, code: "NOT_FOUND", field: "requestId" };
      if (current.revision !== expectedRevision) {
        return { ok: false, code: "REVISION_CONFLICT" };
      }
      const working = copyRequest(current);
      const result = mutator(working, { nextId, now });
      if (!result.ok) return result;
      if (result.next.history.length > maxEvents) {
        return { ok: false, code: "CAPACITY" };
      }
      if (!hasUniqueEventIds(result.next.history)) {
        return { ok: false, code: "ID_COLLISION" };
      }
      const again = byId.get(requestId);
      if (!again || again.revision !== expectedRevision) {
        return { ok: false, code: "REVISION_CONFLICT" };
      }
      const stored = copyRequest(result.next);
      byId.set(requestId, stored);
      return { ok: true, request: copyRequest(stored) };
    },

    get(requestId) {
      const r = byId.get(requestId);
      return r ? copyRequest(r) : null;
    },

    list(filter) {
      const out: UsageRequest[] = [];
      for (const id of [...order].reverse()) {
        const r = byId.get(id);
        if (!r) continue;
        if (filter?.status && r.status !== filter.status) continue;
        if (filter?.datasetVersionId && r.fields.datasetVersionId !== filter.datasetVersionId) {
          continue;
        }
        out.push(copyRequest(r));
      }
      out.sort((a, b) => {
        if (a.updatedAt === b.updatedAt) return a.requestId < b.requestId ? 1 : -1;
        return a.updatedAt < b.updatedAt ? 1 : -1;
      });
      return out;
    },
  };
}
