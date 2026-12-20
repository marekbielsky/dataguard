import {
  LIMITS,
  PERSONAL_DATA_VALUES,
  VISIBILITY_VALUES,
  type CatalogError,
  type DatasetVisibility,
  type PersonalDataStatus,
} from "../contract";

export type ValidatedMetadata = {
  datasetId?: string;
  name: string;
  description: string;
  declaredOrigin: string;
  processingDescription: string;
  ownerId?: string;
  stewardId: string;
  visibility?: DatasetVisibility;
  personalDataStatus?: PersonalDataStatus;
};

function oneString(value: FormDataEntryValue | null, field: string): string | CatalogError {
  if (value == null) return "";
  if (typeof value !== "string") {
    return { ok: false, code: "INVALID_INPUT", field };
  }
  return value;
}

function requireNonEmpty(
  raw: string,
  field: string,
  max: number,
): string | CatalogError {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, code: "INVALID_INPUT", field };
  if (trimmed.length > max) return { ok: false, code: "INVALID_INPUT", field };
  return trimmed;
}

function optionalText(raw: string, field: string, max: number): string | CatalogError {
  const trimmed = raw.trim();
  if (trimmed.length > max) return { ok: false, code: "INVALID_INPUT", field };
  return trimmed;
}

function optionalEnum<T extends string>(
  raw: string,
  field: string,
  allowed: readonly T[],
): T | undefined | CatalogError {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!(allowed as readonly string[]).includes(trimmed)) {
    return { ok: false, code: "INVALID_INPUT", field };
  }
  return trimmed as T;
}

/**
 * Walidacja metadanych multipart przed kosztowną analizą CSV.
 * Opcjonalne visibility / personalDataStatus: brak = domyślne przy nowym zbiorze
 * lub dziedziczenie przy kolejnej wersji (serwis).
 */
export function validateCatalogForm(form: FormData): ValidatedMetadata | CatalogError {
  const nameRaw = oneString(form.get("name"), "name");
  if (typeof nameRaw !== "string") return nameRaw;
  const originRaw = oneString(form.get("declaredOrigin"), "declaredOrigin");
  if (typeof originRaw !== "string") return originRaw;
  const stewardRaw = oneString(form.get("stewardId"), "stewardId");
  if (typeof stewardRaw !== "string") return stewardRaw;
  const ownerRaw = oneString(form.get("ownerId"), "ownerId");
  if (typeof ownerRaw !== "string") return ownerRaw;
  const descRaw = oneString(form.get("description"), "description");
  if (typeof descRaw !== "string") return descRaw;
  const procRaw = oneString(form.get("processingDescription"), "processingDescription");
  if (typeof procRaw !== "string") return procRaw;
  const visRaw = oneString(form.get("visibility"), "visibility");
  if (typeof visRaw !== "string") return visRaw;
  const pdRaw = oneString(form.get("personalDataStatus"), "personalDataStatus");
  if (typeof pdRaw !== "string") return pdRaw;
  const datasetIdRaw = oneString(form.get("datasetId"), "datasetId");
  if (typeof datasetIdRaw !== "string") return datasetIdRaw;

  // Wykryj zduplikowane nazwy pól (FormData.getAll).
  for (const field of [
    "name",
    "declaredOrigin",
    "stewardId",
    "ownerId",
    "description",
    "processingDescription",
    "visibility",
    "personalDataStatus",
    "datasetId",
    "file",
  ] as const) {
    if (form.getAll(field).length > 1) {
      return { ok: false, code: "INVALID_INPUT", field };
    }
  }

  const name = requireNonEmpty(nameRaw, "name", LIMITS.name);
  if (typeof name !== "string") return name;
  const declaredOrigin = requireNonEmpty(originRaw, "declaredOrigin", LIMITS.text);
  if (typeof declaredOrigin !== "string") return declaredOrigin;
  const stewardId = requireNonEmpty(stewardRaw, "stewardId", LIMITS.id);
  if (typeof stewardId !== "string") return stewardId;

  const description = optionalText(descRaw, "description", LIMITS.text);
  if (typeof description !== "string") return description;
  const processingDescription = optionalText(
    procRaw,
    "processingDescription",
    LIMITS.text,
  );
  if (typeof processingDescription !== "string") return processingDescription;

  const visibility = optionalEnum(visRaw, "visibility", VISIBILITY_VALUES);
  if (visibility && typeof visibility === "object" && "ok" in visibility) return visibility;
  const personalDataStatus = optionalEnum(pdRaw, "personalDataStatus", PERSONAL_DATA_VALUES);
  if (
    personalDataStatus &&
    typeof personalDataStatus === "object" &&
    "ok" in personalDataStatus
  ) {
    return personalDataStatus;
  }

  const datasetIdTrimmed = datasetIdRaw.trim();
  if (datasetIdTrimmed && datasetIdTrimmed.length > LIMITS.id) {
    return { ok: false, code: "INVALID_INPUT", field: "datasetId" };
  }

  const isNew = !datasetIdTrimmed;
  let ownerId: string | undefined;
  if (isNew) {
    const owner = requireNonEmpty(ownerRaw, "ownerId", LIMITS.id);
    if (typeof owner !== "string") return owner;
    ownerId = owner;
  } else if (ownerRaw.trim()) {
    const owner = requireNonEmpty(ownerRaw, "ownerId", LIMITS.id);
    if (typeof owner !== "string") return owner;
    ownerId = owner;
  }

  return {
    datasetId: datasetIdTrimmed || undefined,
    name,
    description,
    declaredOrigin,
    processingDescription,
    ownerId,
    stewardId,
    visibility: visibility as DatasetVisibility | undefined,
    personalDataStatus: personalDataStatus as PersonalDataStatus | undefined,
  };
}
