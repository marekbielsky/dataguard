/**
 * DataGuard — Sprint 3
 * Profilowanie formatów kolumn (profileColumns).
 *
 * Dla każdej kolumny poza dokładnym `id` wskazuje dominujący format wartości
 * (NUMBER, DATE, EMAIL, PHONE), TEXT przy braku dominacji (< 80%) albo UNKNOWN
 * przy zbyt małej próbie (< 5 niepustych wartości). Zwraca wyłącznie liczniki
 * i numery rekordów — nigdy surowych wartości. Nie mutuje wejścia, nie wykonuje I/O.
 *
 * Numer rekordu = indeks wiersza + 2 (rekord 1 to nagłówek).
 */
import type { Dataset } from "../../contract.ts";

export type Format = "NUMBER" | "DATE" | "EMAIL" | "PHONE" | "TEXT" | "UNKNOWN";

export type Profile = {
  column: string;
  format: Format;
  matched: number;
  total: number;
  exceptions: number[];
};

type Detected = "NUMBER" | "DATE" | "EMAIL" | "PHONE";

/** Kolejność rozstrzygania remisów. */
const DETECTED_ORDER: readonly Detected[] = ["NUMBER", "DATE", "EMAIL", "PHONE"];

const MIN_SAMPLE = 5;
/** Próg dominacji 0,8 jako ułamek całkowity 4/5 — porównanie bez liczb zmiennoprzecinkowych. */
const SHARE_NUMERATOR = 4;
const SHARE_DENOMINATOR = 5;

const NUMBER_RE = /^-?[0-9]+(?:\.[0-9]+)?$/;
const DATE_RE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const EMAIL_RE = /^([^\s@]+)@[^\s@.]+(?:\.[^\s@.]+)+$/;
const PHONE_RE = /^\+[0-9]{9,15}$/;

function isNumber(raw: string): boolean {
  const value = raw.trim();
  return NUMBER_RE.test(value) && Number.isFinite(Number(value));
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function isDate(raw: string): boolean {
  const match = DATE_RE.exec(raw.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 9999) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

function isEmail(raw: string): boolean {
  return EMAIL_RE.test(raw.trim());
}

function isPhone(raw: string): boolean {
  // Usuwane są wyłącznie spacje ASCII (U+0020) i łączniki.
  return PHONE_RE.test(raw.trim().replace(/[ -]/g, ""));
}

const MATCHERS: Readonly<Record<Detected, (value: string) => boolean>> = {
  NUMBER: isNumber,
  DATE: isDate,
  EMAIL: isEmail,
  PHONE: isPhone,
};

function profileColumn(data: Dataset, columnIndex: number): Profile {
  const column = data.headers[columnIndex];
  const counts: Record<Detected, number> = { NUMBER: 0, DATE: 0, EMAIL: 0, PHONE: 0 };
  let total = 0;

  for (const row of data.rows) {
    const value = (row[columnIndex] ?? "").trim();
    if (value === "") continue;
    total += 1;
    for (const format of DETECTED_ORDER) {
      if (MATCHERS[format](value)) counts[format] += 1;
    }
  }

  if (total < MIN_SAMPLE) {
    return { column, format: "UNKNOWN", matched: 0, total, exceptions: [] };
  }

  // Najwyższy licznik; przy remisie wygrywa format wcześniejszy w DETECTED_ORDER.
  let best: Detected = DETECTED_ORDER[0];
  for (const format of DETECTED_ORDER) {
    if (counts[format] > counts[best]) best = format;
  }

  const matched = counts[best];
  // matched / total < 4/5  ⇔  matched * 5 < total * 4
  if (matched * SHARE_DENOMINATOR < total * SHARE_NUMERATOR) {
    return { column, format: "TEXT", matched: 0, total, exceptions: [] };
  }

  const exceptions: number[] = [];
  data.rows.forEach((row, rowIndex) => {
    const value = (row[columnIndex] ?? "").trim();
    if (value !== "" && !MATCHERS[best](value)) exceptions.push(rowIndex + 2);
  });

  return { column, format: best, matched, total, exceptions };
}

/**
 * Profiluje formaty kolumn zbioru. Pomija kolumnę o nazwie dokładnie `id`;
 * pozostałe zwraca w kolejności nagłówków.
 */
export function profileColumns(data: Dataset): Profile[] {
  const profiles: Profile[] = [];
  data.headers.forEach((header, columnIndex) => {
    if (header === "id") return;
    profiles.push(profileColumn(data, columnIndex));
  });
  return profiles;
}
