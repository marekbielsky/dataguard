/**
 * DataGuard — Sprint 2
 * CHECK-59: CSV parser
 *
 * Docelowa ścieżka integracji dla Damiana:
 * apps/web/src/features/inspection/import/parse-csv.ts
 *
 * Parser odpowiada wyłącznie za strukturę CSV.
 * Nie wykonuje operacji HTTP, zapisu ani normalizacji
 * wartości domenowych.
 */

export type Dataset = {
  headers: string[];
  rows: string[][];
};

export type CsvErrorCode =
  | 'EMPTY_FILE'
  | 'INVALID_HEADER'
  | 'BAD_CSV'
  | 'ROW_WIDTH'
  | 'NO_ROWS';

export type CsvResult =
  | { ok: true; dataset: Dataset }
  | { ok: false; code: CsvErrorCode; record?: number };

type ParserState =
  | 'field-start'
  | 'unquoted'
  | 'quoted'
  | 'after-quote';

export function parseCsv(text: string): CsvResult {
  if (text.trim().length === 0) {
    return { ok: false, code: 'EMPTY_FILE' };
  }

  // Usuwamy tylko jeden BOM na samym początku pliku.
  const input = text.startsWith('\uFEFF')
    ? text.slice(1)
    : text;

  const records: string[][] = [];
  let fields: string[] = [];
  let field = '';
  let state: ParserState = 'field-start';
  let recordOpen = false;

  let index = 0;

  const currentRecord = (): number => records.length + 1;

  const finishField = (): void => {
    fields.push(field);
    field = '';
    state = 'field-start';
  };

  const finishRecord = (): void => {
    finishField();
    records.push(fields);
    fields = [];
    recordOpen = false;
  };

  while (index < input.length) {
    const char = input[index];

    if (state === 'quoted') {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }

        state = 'after-quote';
        index++;
        continue;
      }

      // Wewnątrz cytowania zachowujemy również znaki CR/LF.
      field += char;
      index++;
      continue;
    }

    if (state === 'after-quote') {
      if (char === ',') {
        finishField();
        recordOpen = true;
        index++;
        continue;
      }

      if (char === '\n') {
        finishRecord();
        index++;
        continue;
      }

      if (char === '\r' && input[index + 1] === '\n') {
        finishRecord();
        index += 2;
        continue;
      }

      return {
        ok: false,
        code: 'BAD_CSV',
        record: currentRecord(),
      };
    }

    if (state === 'field-start') {
      if (char === '"') {
        state = 'quoted';
        recordOpen = true;
        index++;
        continue;
      }

      if (char === ',') {
        finishField();
        recordOpen = true;
        index++;
        continue;
      }

      if (char === '\n') {
        finishRecord();
        index++;
        continue;
      }

      if (char === '\r') {
        if (input[index + 1] !== '\n') {
          return {
            ok: false,
            code: 'BAD_CSV',
            record: currentRecord(),
          };
        }

        finishRecord();
        index += 2;
        continue;
      }

      field += char;
      state = 'unquoted';
      recordOpen = true;
      index++;
      continue;
    }

    // Stan unquoted.
    if (char === '"') {
      return {
        ok: false,
        code: 'BAD_CSV',
        record: currentRecord(),
      };
    }

    if (char === ',') {
      finishField();
      recordOpen = true;
      index++;
      continue;
    }

    if (char === '\n') {
      finishRecord();
      index++;
      continue;
    }

    if (char === '\r') {
      if (input[index + 1] !== '\n') {
        return {
          ok: false,
          code: 'BAD_CSV',
          record: currentRecord(),
        };
      }

      finishRecord();
      index += 2;
      continue;
    }

    field += char;
    index++;
  }

  // Niedomknięte cytowanie na końcu pliku.
  if (state === 'quoted') {
    return {
      ok: false,
      code: 'BAD_CSV',
      record: currentRecord(),
    };
  }

  // Nie dodajemy pustego rekordu po jednym końcowym
  // terminatorze LF lub CRLF.
  if (recordOpen || fields.length > 0 || state === 'after-quote') {
    finishRecord();
  }

  if (records.length === 0) {
    return { ok: false, code: 'EMPTY_FILE' };
  }

  // Nagłówki przycinamy, ale wartości danych pozostają bez zmian.
  const headers = records[0].map((header) => header.trim());

  const seenHeaders = new Set<string>();

  for (const header of headers) {
    if (header.length === 0 || seenHeaders.has(header)) {
      return {
        ok: false,
        code: 'INVALID_HEADER',
        record: 1,
      };
    }

    seenHeaders.add(header);
  }

  // Sprawdzanie szerokości rekordów dopiero po analizie
  // składni całego pliku i poprawności nagłówka.
  const expectedWidth = headers.length;

  for (let i = 1; i < records.length; i++) {
    if (records[i].length !== expectedWidth) {
      return {
        ok: false,
        code: 'ROW_WIDTH',
        record: i + 1,
      };
    }
  }

  const rows = records.slice(1);

  if (rows.length === 0) {
    return { ok: false, code: 'NO_ROWS' };
  }

  return {
    ok: true,
    dataset: {
      headers,
      rows,
    },
  };
}
