/**
 * Pure maths for report tables: which rows a page shows, which page buttons to draw, and how a
 * change between two periods reads. Kept apart from the components so it can be tested.
 */

export interface PageWindow {
  /** 1-based page actually shown, clamped to the pages that exist. */
  page: number;
  pages: number;
  /** 0-based slice bounds. */
  start: number;
  end: number;
  /** "Showing 1 to 10 of 42 entries"; 0 to 0 when empty. */
  from: number;
  to: number;
  total: number;
}

export function pageWindow(total: number, page: number, size: number): PageWindow {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, size)));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const start = total ? (p - 1) * size : 0;
  const end = Math.min(total, start + size);
  return { page: p, pages, start, end, from: total ? start + 1 : 0, to: end, total };
}

/** Page buttons: always the first and last, two either side of the current, gaps as null. */
export function pageButtons(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((n) => keep.add(n));
  const sorted = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) out.push(null);
    out.push(n);
  });
  return out;
}

export type Direction = "up" | "down" | "flat";

export interface Change {
  direction: Direction;
  /** "+12.4%", "-6.5%", "0%", or "+3 pts" for a percentage figure. */
  text: string;
  /** True when the change is good news, false when bad, null when neither or unknown. */
  good: boolean | null;
}

/**
 * The change from the previous period. Percentages change in points; other figures in per cent of
 * the previous value. `higherIsBetter` decides the colour, so more cancellations read as bad.
 */
export function changeBetween(
  current: number | null,
  previous: number | null,
  opts: { percentFigure?: boolean; higherIsBetter?: boolean | null } = {},
): Change | null {
  if (current === null || previous === null) return null;
  const diff = current - previous;
  let text: string;
  if (opts.percentFigure) {
    const pts = Math.round(diff * 10) / 10;
    text = `${pts > 0 ? "+" : ""}${pts} pts`;
  } else {
    if (previous === 0) return current === 0 ? { direction: "flat", text: "0%", good: null } : null;
    const pct = Math.round((diff / Math.abs(previous)) * 1000) / 10;
    text = `${pct > 0 ? "+" : ""}${pct}%`;
  }
  const direction: Direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  const better = opts.higherIsBetter;
  const good =
    direction === "flat" || better === null || better === undefined
      ? null
      : (direction === "up") === better;
  return { direction, text, good };
}

/** Sums the numeric values a column holds; null when none of the rows has a number. */
export function columnTotal(values: readonly unknown[]): number | null {
  let sum = 0;
  let any = false;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      sum += v;
      any = true;
    }
  }
  return any ? Math.round(sum * 100) / 100 : null;
}
