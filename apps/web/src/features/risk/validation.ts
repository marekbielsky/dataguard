import type { Answers, CreateRiskAssessmentInput, QuestionId, RiskError } from "./contract.ts";

import { evidenceCodes, type EvidenceNotes } from "../evidence/domain/index.ts";
const ANSWER_VALUES = ["YES", "NO", "UNKNOWN"] as const;
const LIMITS = { intendedUse: 1000, assessedBy: 120 } as const;

const ALL_QUESTION_IDS: readonly QuestionId[] = [
  "PROHIBITED_SIGNAL",
  "HIGH_RISK_CONTEXT",
  "SAFETY_COMPONENT",
  "MATERIAL_IMPACT",
  "REPRESENTATIVENESS",
  "BIAS_REVIEW",
  "DOCUMENTATION",
  "HUMAN_OVERSIGHT",
  "LEGAL_BASIS",
  "MINIMISATION",
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export type ValidatedCreate = CreateRiskAssessmentInput;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateCreateInput(raw: unknown): ValidatedCreate | RiskError {
  if (!isPlainObject(raw)) {
    return { ok: false, code: "INVALID_INPUT", field: "body" };
  }

  const allowed = new Set(["datasetVersionId", "intendedUse", "assessedBy", "answers", "notes"]);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      return { ok: false, code: "INVALID_INPUT", field: key };
    }
  }

  if (typeof raw.datasetVersionId !== "string" || !isUuid(raw.datasetVersionId)) {
    return { ok: false, code: "INVALID_INPUT", field: "datasetVersionId" };
  }
  if (typeof raw.intendedUse !== "string") {
    return { ok: false, code: "INVALID_INPUT", field: "intendedUse" };
  }
  if (typeof raw.assessedBy !== "string") {
    return { ok: false, code: "INVALID_INPUT", field: "assessedBy" };
  }
  if (!isPlainObject(raw.answers)) {
    return { ok: false, code: "INVALID_INPUT", field: "answers" };
  }

  const intendedUse = raw.intendedUse.trim();
  if (intendedUse.length < 1 || intendedUse.length > LIMITS.intendedUse) {
    return { ok: false, code: "INVALID_INPUT", field: "intendedUse" };
  }
  const assessedBy = raw.assessedBy.trim();
  if (assessedBy.length < 1 || assessedBy.length > LIMITS.assessedBy) {
    return { ok: false, code: "INVALID_INPUT", field: "assessedBy" };
  }

  const answerKeys = Object.keys(raw.answers);
  for (const key of answerKeys) {
    if (!(ALL_QUESTION_IDS as readonly string[]).includes(key)) {
      return { ok: false, code: "INVALID_INPUT", field: `answers.${key}` };
    }
  }
  for (const id of ALL_QUESTION_IDS) {
    if (!(id in raw.answers)) {
      return { ok: false, code: "INVALID_INPUT", field: `answers.${id}` };
    }
    const v = raw.answers[id];
    if (typeof v !== "string" || !(ANSWER_VALUES as readonly string[]).includes(v)) {
      return { ok: false, code: "INVALID_INPUT", field: `answers.${id}` };
    }
  }

  const notes: EvidenceNotes = {};
  if (raw.notes !== undefined) {
    if (
      !isPlainObject(raw.notes) ||
      Object.keys(raw.notes).some((k) => !evidenceCodes.some((code) => k === code))
    )
      return { ok: false, code: "INVALID_INPUT", field: "notes" };
    for (const code of evidenceCodes) {
      const value = raw.notes[code];
      if (value === undefined) continue;
      if (typeof value !== "string" || value.length > 500)
        return { ok: false, code: "INVALID_INPUT", field: "notes." + code };
      if (value.trim()) notes[code] = value.trim();
    }
  }
  const answers = {} as Answers;
  for (const id of ALL_QUESTION_IDS) {
    answers[id] = raw.answers[id] as Answers[QuestionId];
  }

  return {
    datasetVersionId: raw.datasetVersionId,
    intendedUse,
    assessedBy,
    answers,
    ...(raw.notes === undefined ? {} : { notes }),
  };
}
