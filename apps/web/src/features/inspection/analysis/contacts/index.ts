/**
 * DataGuard — Sprint 3
 * Klasyfikacja kolumn kontaktowych (classifyContacts).
 *
 * Dla każdej kolumny poza dokładnym `id` wskazuje etykietę EMAIL, PHONE albo UNKNOWN.
 * Ocena = 0,8 × udział pasujących wartości + 0,2 za nazwę kolumny z listy aliasów.
 * To siła reguły, a nie prawdopodobieństwo. Wynik zawiera tylko liczniki i nazwę kolumny,
 * nigdy adresów ani numerów. Nie mutuje wejścia, nie wykonuje I/O.
 */
import type { Dataset } from "../../contract.ts";

export type ContactLabel = "EMAIL" | "PHONE" | "UNKNOWN";

export type Contact = {
  column: string;
  label: ContactLabel;
  matched: number;
  total: number;
  headerMatch: boolean;
  score: number;
};

type Candidate = {
  label: "EMAIL" | "PHONE";
  matched: number;
  headerMatch: boolean;
  /** Licznik oceny; wspólny mianownik obu kandydatów to 5 × total. */
  points: number;
};

/** Najmniejsza liczba niepustych wartości, przy której klasyfikujemy kolumnę. */
const MIN_SAMPLE = 5;

const EMAIL_RE = /^([^\s@]+)@[^\s@.]+(?:\.[^\s@.]+)+$/;
const PHONE_RE = /^\+[0-9]{9,15}$/;

const EMAIL_ALIASES: readonly string[] = ["email", "e-mail", "mail"];
const PHONE_ALIASES: readonly string[] = ["phone", "tel", "telefon"];

function isEmail(raw: string): boolean {
  return EMAIL_RE.test(raw.trim());
}

function isPhone(raw: string): boolean {
  // Usuwane są wyłącznie spacje ASCII (U+0020) i łączniki.
  return PHONE_RE.test(raw.trim().replace(/[ -]/g, ""));
}

function evaluate(
  label: Candidate["label"],
  values: readonly string[],
  matches: (value: string) => boolean,
  header: string,
  aliases: readonly string[],
): Candidate {
  const matched = values.filter(matches).length;
  const headerMatch = aliases.includes(header.trim().toLowerCase());
  // 0,8 × matched/total + 0,2 × h  =  (4 × matched + h × total) / (5 × total)
  const points = 4 * matched + Number(headerMatch) * values.length;
  return { label, matched, headerMatch, points };
}

function classifyColumn(data: Dataset, columnIndex: number): Contact {
  const column = data.headers[columnIndex];
  const values = data.rows.map((row) => row[columnIndex].trim()).filter((value) => value !== "");
  const total = values.length;
  const unknown: Contact = {
    column,
    label: "UNKNOWN",
    matched: 0,
    total,
    headerMatch: false,
    score: 0,
  };

  if (total < MIN_SAMPLE) return unknown;

  const email = evaluate("EMAIL", values, isEmail, column, EMAIL_ALIASES);
  const phone = evaluate("PHONE", values, isPhone, column, PHONE_ALIASES);
  if (email.points === phone.points) return unknown;

  const best = email.points > phone.points ? email : phone;
  // Próg 0,75 na liczbach całkowitych: points / (5 × total) < 3/4  ⇔  4 × points < 15 × total
  if (4 * best.points < 15 * total) return unknown;

  return {
    column,
    label: best.label,
    matched: best.matched,
    total,
    headerMatch: best.headerMatch,
    score: best.points / (5 * total),
  };
}

/**
 * Klasyfikuje kolumny kontaktowe. Pomija kolumnę o nazwie dokładnie `id`;
 * pozostałe zwraca w kolejności nagłówków.
 */
export function classifyContacts(data: Dataset): Contact[] {
  return data.headers.flatMap((header, columnIndex) =>
    header === "id" ? [] : [classifyColumn(data, columnIndex)],
  );
}
