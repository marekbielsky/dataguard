import type {
  RequestError,
  RequestFields,
  RequestPorts,
  RequestResponse,
  RequestRiskEvidence,
  RequestSubject,
  ResolveActor,
  UsageRequest,
} from "../contract.ts";
import {
  copyFields,
  copyRisk,
  copySubject,
  emptyFields,
  expectedReviewRoles,
} from "../domain/copy.ts";
import type { RequestStore } from "../storage/create-request-store.ts";

export type RequestServiceDeps = {
  store: RequestStore;
  ports: RequestPorts;
  resolveActor: ResolveActor;
  nextId: () => string;
  now: () => string;
};

async function loadCatalogSubject(
  ports: RequestPorts,
  datasetVersionId: string,
  applicantId: string,
): Promise<RequestSubject | RequestError> {
  const subject = await ports.resolveSubject(datasetVersionId);
  if (!subject) return { ok: false, code: "NOT_FOUND", field: "datasetVersionId" };
  if (subject.datasetVersionId !== datasetVersionId) {
    return { ok: false, code: "SUBJECT_MISMATCH" };
  }
  if (subject.visibility !== "CATALOG") {
    return { ok: false, code: "INELIGIBLE_SUBJECT", field: "datasetVersionId" };
  }
  if (subject.ownerId === applicantId) {
    return { ok: false, code: "FORBIDDEN", field: "datasetVersionId" };
  }
  return subject;
}

async function verifyReport(
  ports: RequestPorts,
  subject: RequestSubject,
  inspectionId: string | null,
): Promise<RequestError | null> {
  if (inspectionId === null) return null;
  if (subject.inspectionId !== inspectionId) {
    return { ok: false, code: "REPORT_MISMATCH", field: "inspectionId" };
  }
  if (!(await ports.hasInspection(inspectionId))) {
    return { ok: false, code: "REPORT_UNAVAILABLE", field: "inspectionId" };
  }
  return null;
}

async function verifyRisk(
  ports: RequestPorts,
  subject: RequestSubject,
  fields: RequestFields,
): Promise<RequestRiskEvidence | null | RequestError> {
  if (fields.assessmentId === null) return null;
  if (fields.inspectionId === null) {
    return { ok: false, code: "INVALID_INPUT", field: "assessmentId" };
  }
  const risk = await ports.resolveRisk(fields.assessmentId);
  if (!risk) return { ok: false, code: "RISK_UNAVAILABLE", field: "assessmentId" };
  const ok =
    risk.assessmentId === fields.assessmentId &&
    risk.datasetId === subject.datasetId &&
    risk.datasetVersionId === subject.datasetVersionId &&
    risk.inspectionId === fields.inspectionId &&
    risk.inspectionId === subject.inspectionId &&
    risk.source === subject.source &&
    risk.personalDataStatus === subject.personalDataStatus &&
    risk.intendedUse.trim() === fields.intendedUse.trim() &&
    risk.humanReviewRequired === true;
  if (!ok) return { ok: false, code: "RISK_MISMATCH", field: "assessmentId" };
  return { ...risk, humanReviewRequired: true };
}

function isErr(v: unknown): v is RequestError {
  return typeof v === "object" && v !== null && "ok" in v && (v as RequestError).ok === false;
}

export async function createRequest(
  input: {
    actorId: string;
    fields: Partial<RequestFields> & { datasetVersionId: string };
  },
  deps: RequestServiceDeps,
): Promise<RequestResponse> {
  const actor = await deps.resolveActor(input.actorId);
  if (!actor) return { ok: false, code: "INVALID_ACTOR", field: "actorId" };

  const subject = await loadCatalogSubject(
    deps.ports,
    input.fields.datasetVersionId,
    actor.actorId,
  );
  if (isErr(subject)) return subject;

  const fields = emptyFields(subject.datasetVersionId);
  for (const key of [
    "intendedUse",
    "usageScope",
    "justification",
    "riskNotes",
    "inspectionId",
    "assessmentId",
  ] as const) {
    if (input.fields[key] !== undefined) {
      (fields as Record<string, unknown>)[key] = input.fields[key];
    }
  }

  const reportErr = await verifyReport(deps.ports, subject, fields.inspectionId);
  if (reportErr) return reportErr;
  const riskOrErr = await verifyRisk(deps.ports, subject, fields);
  if (isErr(riskOrErr)) return riskOrErr;

  const requestId = deps.nextId();
  const ts = deps.now();
  const request: UsageRequest = {
    requestId,
    applicantId: actor.actorId,
    status: "DRAFT",
    revision: 1,
    createdAt: ts,
    updatedAt: ts,
    fields: copyFields(fields),
    subject: copySubject(subject),
    riskEvidence: copyRisk(riskOrErr),
    submission: null,
    history: [
      {
        eventId: deps.nextId(),
        requestId,
        actorId: actor.actorId,
        actorRole: "APPLICANT",
        occurredAt: ts,
        action: "CREATED",
        fromStatus: null,
        toStatus: "DRAFT",
        previousDatasetVersionId: null,
        datasetVersionId: subject.datasetVersionId,
        datasetId: subject.datasetId,
        previousDatasetId: null,
        changedFields: ["datasetVersionId"],
        revision: 1,
        message: "Utworzono wniosek roboczy.",
      },
    ],
  };

  const saved = deps.store.saveNew(request);
  if (!saved.ok) return { ok: false, code: saved.code };
  return { ok: true, request: saved.request };
}

export async function patchRequest(
  requestId: string,
  input: {
    actorId: string;
    expectedRevision: number;
    changes: Partial<RequestFields>;
  },
  deps: RequestServiceDeps,
): Promise<RequestResponse> {
  const actor = await deps.resolveActor(input.actorId);
  if (!actor) return { ok: false, code: "INVALID_ACTOR", field: "actorId" };

  const current = deps.store.get(requestId);
  if (!current) return { ok: false, code: "NOT_FOUND", field: "requestId" };
  if (current.applicantId !== actor.actorId) return { ok: false, code: "FORBIDDEN" };
  if (current.status !== "DRAFT") return { ok: false, code: "INVALID_STATE" };
  if (current.revision !== input.expectedRevision) {
    return { ok: false, code: "REVISION_CONFLICT" };
  }

  const ch = input.changes;
  const prevVersionId = current.fields.datasetVersionId;
  const prevDatasetId = current.subject.datasetId;
  const nextFields = copyFields(current.fields);
  let nextSubject = copySubject(current.subject);
  let nextRisk = copyRisk(current.riskEvidence);
  const changed = new Set<keyof RequestFields>();

  // F06: zawsze potwierdź bieżącą wersję katalogu (istnienie + kwalifikowalność)
  {
    const live = await loadCatalogSubject(deps.ports, nextFields.datasetVersionId, actor.actorId);
    if (isErr(live)) return live;
    nextSubject = copySubject(live);
  }

  if (ch.datasetVersionId !== undefined && ch.datasetVersionId !== prevVersionId) {
    if (ch.inspectionId != null || ch.assessmentId != null) {
      return { ok: false, code: "INVALID_INPUT", field: "changes" };
    }
    const subject = await loadCatalogSubject(deps.ports, ch.datasetVersionId, actor.actorId);
    if (isErr(subject)) return subject;
    nextSubject = copySubject(subject);
    nextFields.datasetVersionId = subject.datasetVersionId;
    nextFields.inspectionId = null;
    nextFields.assessmentId = null;
    nextRisk = null;
    changed.add("datasetVersionId");
    changed.add("inspectionId");
    changed.add("assessmentId");
  }

  if (ch.intendedUse !== undefined) {
    const prev = nextFields.intendedUse;
    if (prev !== ch.intendedUse) {
      nextFields.intendedUse = ch.intendedUse;
      changed.add("intendedUse");
      if (prev.trim() !== ch.intendedUse.trim()) {
        // Nowe assessmentId w tym samym PATCH jest dozwolone (verifyRisk sprawdzi zgodność).
        // Bez nowego assessmentId — odłącz starą ocenę (cel się zmienił).
        if (ch.assessmentId === undefined) {
          if (nextFields.assessmentId !== null) {
            nextFields.assessmentId = null;
            changed.add("assessmentId");
          }
          nextRisk = null;
        } else {
          nextRisk = null;
        }
      }
    }
  }

  for (const key of ["usageScope", "justification", "riskNotes"] as const) {
    if (ch[key] !== undefined && nextFields[key] !== ch[key]) {
      nextFields[key] = ch[key]!;
      changed.add(key);
    }
  }

  if (ch.inspectionId !== undefined && !changed.has("datasetVersionId")) {
    if (nextFields.inspectionId !== ch.inspectionId) {
      if (ch.inspectionId === null) {
        if (ch.assessmentId != null) {
          return { ok: false, code: "INVALID_INPUT", field: "changes.assessmentId" };
        }
        nextFields.inspectionId = null;
        nextFields.assessmentId = null;
        nextRisk = null;
        changed.add("inspectionId");
        changed.add("assessmentId");
      } else {
        nextFields.inspectionId = ch.inspectionId;
        changed.add("inspectionId");
      }
    }
  }

  if (ch.assessmentId !== undefined && !changed.has("assessmentId")) {
    if (nextFields.assessmentId !== ch.assessmentId) {
      nextFields.assessmentId = ch.assessmentId;
      changed.add("assessmentId");
      if (ch.assessmentId === null) nextRisk = null;
    }
  }

  if (changed.size === 0) return { ok: false, code: "NO_CHANGES" };

  const reportErr = await verifyReport(deps.ports, nextSubject, nextFields.inspectionId);
  if (reportErr) return reportErr;
  const riskOrErr = await verifyRisk(deps.ports, nextSubject, nextFields);
  if (isErr(riskOrErr)) return riskOrErr;
  nextRisk = copyRisk(riskOrErr);

  const result = deps.store.updateIf(requestId, input.expectedRevision, (cur, ctx) => {
    if (cur.applicantId !== actor.actorId) return { ok: false, code: "FORBIDDEN" };
    if (cur.status !== "DRAFT") return { ok: false, code: "INVALID_STATE" };
    const ts = ctx.now();
    const revision = cur.revision + 1;
    const next: UsageRequest = {
      ...cur,
      revision,
      updatedAt: ts,
      fields: copyFields(nextFields),
      subject: copySubject(nextSubject),
      riskEvidence: copyRisk(nextRisk),
      history: [
        ...cur.history,
        {
          eventId: ctx.nextId(),
          requestId: cur.requestId,
          actorId: actor.actorId,
          actorRole: "APPLICANT",
          occurredAt: ts,
          action: "UPDATED",
          fromStatus: "DRAFT",
          toStatus: "DRAFT",
          previousDatasetVersionId: prevVersionId,
          datasetVersionId: nextFields.datasetVersionId,
          datasetId: nextSubject.datasetId,
          previousDatasetId: prevDatasetId,
          changedFields: [...changed],
          revision,
          message: "Zaktualizowano wniosek roboczy.",
        },
      ],
    };
    return { ok: true, next };
  });

  if (!result.ok) {
    return { ok: false, code: result.code as RequestError["code"], field: result.field };
  }
  return { ok: true, request: result.request };
}

export async function submitRequest(
  requestId: string,
  input: { actorId: string; expectedRevision: number },
  deps: RequestServiceDeps,
): Promise<RequestResponse> {
  const actor = await deps.resolveActor(input.actorId);
  if (!actor) return { ok: false, code: "INVALID_ACTOR", field: "actorId" };

  const current = deps.store.get(requestId);
  if (!current) return { ok: false, code: "NOT_FOUND", field: "requestId" };
  if (current.applicantId !== actor.actorId) return { ok: false, code: "FORBIDDEN" };
  if (current.status !== "DRAFT") return { ok: false, code: "INVALID_STATE" };
  if (current.revision !== input.expectedRevision) {
    return { ok: false, code: "REVISION_CONFLICT" };
  }

  const subject = await loadCatalogSubject(
    deps.ports,
    current.fields.datasetVersionId,
    actor.actorId,
  );
  if (isErr(subject)) return subject;

  const f = current.fields;
  if (
    !f.intendedUse.trim() ||
    !f.usageScope.trim() ||
    !f.justification.trim() ||
    !f.riskNotes.trim()
  ) {
    return { ok: false, code: "INCOMPLETE_REQUEST" };
  }
  if (f.inspectionId === null) {
    return { ok: false, code: "REPORT_REQUIRED", field: "inspectionId" };
  }
  const reportErr = await verifyReport(deps.ports, subject, f.inspectionId);
  if (reportErr) return reportErr;
  const riskOrErr = await verifyRisk(deps.ports, subject, f);
  if (isErr(riskOrErr)) return riskOrErr;

  const result = deps.store.updateIf(requestId, input.expectedRevision, (cur, ctx) => {
    if (cur.applicantId !== actor.actorId) return { ok: false, code: "FORBIDDEN" };
    if (cur.status !== "DRAFT") return { ok: false, code: "INVALID_STATE" };
    const ts = ctx.now();
    const revision = cur.revision + 1;
    const fields = copyFields(cur.fields);
    const riskEvidence = copyRisk(riskOrErr);
    const next: UsageRequest = {
      ...cur,
      status: "SUBMITTED",
      revision,
      updatedAt: ts,
      subject: copySubject(subject),
      fields,
      riskEvidence,
      submission: {
        submittedAt: ts,
        subject: copySubject(subject),
        fields: copyFields(fields),
        riskEvidence,
        expectedReviewRoles: expectedReviewRoles(subject.personalDataStatus),
      },
      history: [
        ...cur.history,
        {
          eventId: ctx.nextId(),
          requestId: cur.requestId,
          actorId: actor.actorId,
          actorRole: "APPLICANT",
          occurredAt: ts,
          action: "SUBMITTED",
          fromStatus: "DRAFT",
          toStatus: "SUBMITTED",
          previousDatasetVersionId: cur.fields.datasetVersionId,
          datasetVersionId: fields.datasetVersionId,
          datasetId: subject.datasetId,
          previousDatasetId: cur.subject.datasetId,
          changedFields: [],
          revision,
          message: "Złożono wniosek — oczekuje na ocenę człowieka.",
        },
      ],
    };
    return { ok: true, next };
  });

  if (!result.ok) {
    return { ok: false, code: result.code as RequestError["code"], field: result.field };
  }
  return { ok: true, request: result.request };
}
