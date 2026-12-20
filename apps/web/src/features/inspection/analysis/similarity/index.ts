/**
 * DataGuard — Sprint 3
 * Wyszukiwanie podobnych rekordów w jednej kolumnie (odległość Levenshteina).
 * Wynik to kandydaci do ręcznego przeglądu: moduł nie łączy rekordów
 * i nie zwraca wartości tekstowych.
 */
import type { Dataset } from "../../contract.ts";

export type SimilarPair = {
  /** Numer rekordu CSV (indeks wiersza + 2; rekord 1 = nagłówek). */
  left: number;
  right: number;
  distance: number;
  similarity: number;
};

export type Pairs = {
  column: string;
  /** Liczba ocenionych par (maks. 10 000). */
  comparisons: number;
  /** true, gdy istniała kolejna para poza budżetem porównań. */
  truncated: boolean;
  /** Liczba wartości dłuższych niż 100 punktów kodowych, pominiętych. */
  skippedLong: number;
  pairs: SimilarPair[];
};

const KEY_COLUMN = "id";
const MIN_LENGTH = 5;
const MAX_LENGTH = 100;
const MAX_COMPARISONS = 10000;
const MAX_PAIRS = 20;

type Candidate = { left: number; right: number; distance: number; maxLen: number };
type Entry = { record: number; chars: string[] };

function normalize(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase("pl-PL").trim().replace(/\s+/g, " ");
}

/** Levenshtein (koszt 1 za wstawienie, usunięcie, podmianę), dwa wiersze DP. */
function levenshtein(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    const swap = prev;
    prev = cur;
    cur = swap;
  }
  return prev[b.length];
}

/** Ujemny wynik = `a` jest lepsza. Podobieństwo porównywane dokładnie (bez ułamków zmiennoprzecinkowych). */
function compareCandidates(a: Candidate, b: Candidate): number {
  const bySimilarity = a.distance * b.maxLen - b.distance * a.maxLen;
  if (bySimilarity !== 0) return bySimilarity;
  return a.left - b.left || a.right - b.right;
}

function keepBest(best: Candidate[], candidate: Candidate): void {
  if (best.length >= MAX_PAIRS && compareCandidates(candidate, best[best.length - 1]) >= 0) return;
  let at = best.length;
  while (at > 0 && compareCandidates(candidate, best[at - 1]) < 0) at--;
  best.splice(at, 0, candidate);
  if (best.length > MAX_PAIRS) best.pop();
}

export function findSimilar(data: Dataset, column: string): Pairs {
  const index = data.headers.indexOf(column);
  if (column === KEY_COLUMN || index === -1) throw new RangeError("INVALID_COLUMN");

  let skippedLong = 0;
  const groups = new Map<string, Entry[]>();
  data.rows.forEach((row, rowIndex) => {
    const chars = Array.from(normalize(row[index]));
    if (chars.length < MIN_LENGTH) return;
    if (chars.length > MAX_LENGTH) {
      skippedLong++;
      return;
    }
    const key = chars[0] + chars[1];
    const entry: Entry = { record: rowIndex + 2, chars };
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  });

  const best: Candidate[] = [];
  let comparisons = 0;
  let truncated = false;

  search: for (const group of groups.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        if (comparisons >= MAX_COMPARISONS) {
          truncated = true;
          break search;
        }
        comparisons++;
        const a = group[i];
        const b = group[j];
        const maxLen = Math.max(a.chars.length, b.chars.length);
        // Różnica długości to dolne ograniczenie odległości: pomijamy zbędne DP.
        if (10 * Math.abs(a.chars.length - b.chars.length) > maxLen) continue;
        const distance = levenshtein(a.chars, b.chars);
        if (10 * distance <= maxLen) {
          keepBest(best, { left: a.record, right: b.record, distance, maxLen });
        }
      }
    }
  }

  return {
    column,
    comparisons,
    truncated,
    skippedLong,
    pairs: best.map(({ left, right, distance, maxLen }) => ({
      left,
      right,
      distance,
      similarity: 1 - distance / maxLen,
    })),
  };
}
