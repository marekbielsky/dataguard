import type { RequestError, RequestFields, RequestStatus } from "./contract.ts";

const FIELD_KEYS = [
  "datasetVersionId",
  "intendedUse",
  "usageScope",
  "justification",
  "riskNotes",
  "inspectionId",
  "assessmentId",
] as const;

const LIMITS = { intendedUse: 1000, text: 2000, actor: 120 } as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimText(
  value: unknown,
  field: string,
  max: number,
  allowEmpty: boolean,
): string | RequestError {
  if (typeof value !== "string") return { ok: false, code: "INVALID_INPUT", field };
  const t = value.trim();
  if (!allowEmpty && t.length < 1) return { ok: false, code: "INVALID_INPUT", field };
  if (t.length > max) return { ok: false, code: "INVALID_INPUT", field };
  return t;
}

function optionalId(value: unknown, field: string): string | null | RequestError {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return { ok: false, code: "INVALID_INPUT", field };
  const t = value.trim();
  if (t === "") return null;
  if (!isUuid(t)) return { ok: false, code: "INVALID_INPUT", field };
  return t;
}

export function parseActorId(raw: unknown): string | RequestError {
  if (!isPlainObject(raw) || typeof raw.actorId !== "string") {
    return { ok: false, code: "INVALID_INPUT", field: "actorId" };
  }
  const t = raw.actorId.trim();
  if (t.length < 1 || t.length > LIMITS.actor) {
    return { ok: false, code: "INVALID_INPUT", field: "actorId" };
  }
  return t;
}

export function parseExpectedRevision(raw: unknown): number | RequestError {
  if (!isPlainObject(raw)) return { ok: false, code: "INVALID_INPUT", field: "expectedRevision" };
  const v = raw.expectedRevision;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
    return { ok: false, code: "INVALID_INPUT", field: "expectedRevision" };
  }
  return v;
}

export function parseCreateBody(
  raw: unknown,
):
  | { actorId: string; fields: Partial<RequestFields> & { datasetVersionId: string } }
  | RequestError {
  if (!isPlainObject(raw)) return { ok: false, code: "INVALID_INPUT", field: "body" };
  for (const k of Object.keys(raw)) {
    if (k !== "actorId" && k !== "fields") return { ok: false, code: "INVALID_INPUT", field: k };
  }
  const actorId = parseActorId(raw);
  if (typeof actorId !== "string") return actorId;
  if (!isPlainObject(raw.fields)) return { ok: false, code: "INVALID_INPUT", field: "fields" };
  for (const k of Object.keys(raw.fields)) {
    if (!(FIELD_KEYS as readonly string[]).includes(k)) {
      return { ok: false, code: "INVALID_INPUT", field: `fields.${k}` };
    }
  }
  if (typeof raw.fields.datasetVersionId !== "string" || !isUuid(raw.fields.datasetVersionId)) {
    return { ok: false, code: "INVALID_INPUT", field: "fields.datasetVersionId" };
  }
  const fields: Partial<RequestFields> & { datasetVersionId: string } = {
    datasetVersionId: raw.fields.datasetVersionId,
  };
  if ("intendedUse" in raw.fields) {
    const v = trimText(raw.fields.intendedUse, "fields.intendedUse", LIMITS.intendedUse, true);
    if (typeof v !== "string") return v;
    fields.intendedUse = v;
  }
  if ("usageScope" in raw.fields) {
    const v = trimText(raw.fields.usageScope, "fields.usageScope", LIMITS.text, true);
    if (typeof v !== "string") return v;
    fields.usageScope = v;
  }
  if ("justification" in raw.fields) {
    const v = trimText(raw.fields.justification, "fields.justification", LIMITS.text, true);
    if (typeof v !== "string") return v;
    fields.justification = v;
  }
  if ("riskNotes" in raw.fields) {
    const v = trimText(raw.fields.riskNotes, "fields.riskNotes", LIMITS.text, true);
    if (typeof v !== "string") return v;
    fields.riskNotes = v;
  }
  if ("inspectionId" in raw.fields) {
    const v = optionalId(raw.fields.inspectionId, "fields.inspectionId");
    if (v !== null && typeof v !== "string") return v;
    fields.inspectionId = v;
  }
  if ("assessmentId" in raw.fields) {
    const v = optionalId(raw.fields.assessmentId, "fields.assessmentId");
    if (v !== null && typeof v !== "string") return v;
    fields.assessmentId = v;
  }
  return { actorId, fields };
}

export function parsePatchBody(
  raw: unknown,
): { actorId: string; expectedRevision: number; changes: Partial<RequestFields> } | RequestError {
  if (!isPlainObject(raw)) return { ok: false, code: "INVALID_INPUT", field: "body" };
  for (const k of Object.keys(raw)) {
    if (k !== "actorId" && k !== "expectedRevision" && k !== "changes") {
      return { ok: false, code: "INVALID_INPUT", field: k };
    }
  }
  const actorId = parseActorId(raw);
  if (typeof actorId !== "string") return actorId;
  const expectedRevision = parseExpectedRevision(raw);
  if (typeof expectedRevision !== "number") return expectedRevision;
  if (!isPlainObject(raw.changes) || Object.keys(raw.changes).length === 0) {
    return { ok: false, code: "INVALID_INPUT", field: "changes" };
  }
  const changes: Partial<RequestFields> = {};
  for (const k of Object.keys(raw.changes)) {
    if (!(FIELD_KEYS as readonly string[]).includes(k)) {
      return { ok: false, code: "INVALID_INPUT", field: `changes.${k}` };
    }
    const key = k as keyof RequestFields;
    if (key === "datasetVersionId") {
      if (typeof raw.changes[k] !== "string" || !isUuid(raw.changes[k] as string)) {
        return { ok: false, code: "INVALID_INPUT", field: "changes.datasetVersionId" };
      }
      changes.datasetVersionId = raw.changes[k] as string;
    } else if (
      key === "intendedUse" ||
      key === "usageScope" ||
      key === "justification" ||
      key === "riskNotes"
    ) {
      const max = key === "intendedUse" ? LIMITS.intendedUse : LIMITS.text;
      const v = trimText(raw.changes[k], `changes.${key}`, max, true);
      if (typeof v !== "string") return v;
      changes[key] = v;
    } else if (key === "inspectionId" || key === "assessmentId") {
      const v = optionalId(raw.changes[k], `changes.${key}`);
      if (v !== null && typeof v !== "string") return v;
      changes[key] = v;
    }
  }
  return { actorId, expectedRevision, changes };
}

export function parseSubmitBody(
  raw: unknown,
): { actorId: string; expectedRevision: number } | RequestError {
  if (!isPlainObject(raw)) return { ok: false, code: "INVALID_INPUT", field: "body" };
  for (const k of Object.keys(raw)) {
    if (k !== "actorId" && k !== "expectedRevision") {
      return { ok: false, code: "INVALID_INPUT", field: k };
    }
  }
  const actorId = parseActorId(raw);
  if (typeof actorId !== "string") return actorId;
  const expectedRevision = parseExpectedRevision(raw);
  if (typeof expectedRevision !== "number") return expectedRevision;
  return { actorId, expectedRevision };
}

export function parseStatusFilter(value: string | null): RequestStatus | null | RequestError {
  if (value === null || value === "") return null;
  if (value === "DRAFT" || value === "SUBMITTED") return value;
  return { ok: false, code: "INVALID_INPUT", field: "status" };
}
