/** One deposit read from a bank's CSV export. */
export type BankRow = { date: string; amount: number; reference: string; description: string };

/** Splits CSV text into rows of cells, honouring quotes and commas inside them. */
function cellsOf(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r" && ch !== "\uFEFF") cell += ch;
  }
  endRow();
  return rows;
}

const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";

/** "01/12/2026", "1 Dec 2026" or "2026-12-01" as "2026-12-01"; empty when it isn't a real date. */
function isoDate(text: string) {
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(text);
  const named = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{2,4})$/i.exec(text);
  let y = 0;
  let m = 0;
  let d = 0;
  if (ymd) [y, m, d] = [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])];
  else if (dmy) [y, m, d] = [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])];
  else if (named) {
    const at = MONTHS.indexOf((named[2] ?? "").toLowerCase());
    if (at < 0 || at % 3) return "";
    [y, m, d] = [Number(named[3]), at / 3 + 1, Number(named[1])];
  } else return "";
  if (y < 100) y += 2000;
  const real = new Date(Date.UTC(y, m - 1, d));
  if (real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return "";
  return real.toISOString().slice(0, 10);
}

function money(text: string) {
  const negative = /^\(.*\)$/.test(text) || /-/.test(text) || /\bDR$/i.test(text);
  const digits = text.replace(/[^\d.]/g, "");
  if (!digits || Number.isNaN(Number(digits))) return null;
  return negative ? -Number(digits) : Number(digits);
}

/**
 * Deposits in a bank statement CSV. Works with a header row (Date, Amount or Credit, Description,
 * and Reference when there is one) and with the plain Date, Amount, Description layout some banks
 * export. Money going out is left out, because only receipts are matched. `skipped` counts rows
 * that couldn't be read, so nothing is dropped silently.
 */
export function readBankCsv(text: string): { rows: BankRow[]; skipped: number; error: string } {
  const all = cellsOf(text);
  const first = all[0];
  if (!first) return { rows: [], skipped: 0, error: "The file is empty." };
  const head = first.map((c) => c.toLowerCase());
  const col = (...names: RegExp[]) => {
    for (const n of names) {
      const at = head.findIndex((h) => n.test(h));
      if (at >= 0) return at;
    }
    return -1;
  };
  const hasHead = !isoDate(first[0] ?? "") && head.some((h) => /date/.test(h));
  const at = hasHead
    ? {
        date: col(/date/),
        amount: col(/^credit/, /deposit|money in/, /amount/),
        description: col(/description|narrative|details|transaction/),
        reference: col(/reference|^ref/),
      }
    : { date: 0, amount: 1, description: 2, reference: -1 };
  if (at.date < 0 || at.amount < 0)
    return {
      rows: [],
      skipped: 0,
      error: "The file needs a Date column and an Amount or Credit column.",
    };
  const rows: BankRow[] = [];
  let skipped = 0;
  for (const r of hasHead ? all.slice(1) : all) {
    const date = isoDate(r[at.date] ?? "");
    const raw = r[at.amount] ?? "";
    const amount = money(raw);
    // An empty credit cell is a withdrawal, not a mistake.
    if (date && !raw) continue;
    if (!date || amount === null) {
      skipped++;
      continue;
    }
    if (amount <= 0) continue;
    const description = (r[at.description] ?? "").slice(0, 200);
    const given = at.reference >= 0 ? (r[at.reference] ?? "") : "";
    const last = description
      .split(/\s+/)
      .filter((w) => /\d/.test(w))
      .at(-1);
    rows.push({ date, amount, reference: (given || last || "").slice(0, 80), description });
  }
  const error = rows.length ? "" : "No deposits were found in this file.";
  return { rows, skipped, error };
}
