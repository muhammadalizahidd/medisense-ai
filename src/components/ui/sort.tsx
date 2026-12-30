"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Key = string | number | boolean | null | undefined;
type Chosen = { id: string; down: boolean } | null;

const empty = (v: Key) => v === null || v === undefined || v === "";

/** Orders two values; an empty one always goes last, whichever way the column runs. */
export function compareKeys(a: Key, b: Key, down = false) {
  if (empty(a) || empty(b)) return Number(empty(a)) - Number(empty(b));
  const by =
    typeof a === "string" && typeof b === "string"
      ? a.localeCompare(b, "en-AU", { numeric: true, sensitivity: "base" })
      : Number(a) - Number(b);
  return down ? -by : by;
}

/**
 * Sorting for a table. A list keeps the order the page gave it, most urgent first, until somebody
 * clicks a heading: once for A to Z, again for Z to A, and a third time for the page's own order.
 */
export function useSort() {
  const [chosen, setChosen] = useState<Chosen>(null);
  return {
    chosen,
    /** Changes with the order, for keying a pager. */
    key: chosen ? `${chosen.id}${chosen.down ? "-" : "+"}` : "",
    press: (id: string) =>
      setChosen((c) => (c?.id !== id ? { id, down: false } : c.down ? null : { id, down: true })),
    apply: <T,>(rows: readonly T[], columns: Record<string, (row: T) => Key>): T[] => {
      const read = chosen && columns[chosen.id];
      return read
        ? [...rows].sort((a, b) => compareKeys(read(a), read(b), chosen.down))
        : [...rows];
    },
  };
}
export type Sort = ReturnType<typeof useSort>;

/** A column heading that sorts its table. */
export function SortTh({
  sort,
  id,
  className,
  children,
}: {
  sort: Sort;
  id: string;
  className?: string;
  children: ReactNode;
}) {
  const on = sort.chosen?.id === id;
  const Icon = !on ? ChevronsUpDown : sort.chosen?.down ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-sort={!on ? "none" : sort.chosen?.down ? "descending" : "ascending"}
      className={className}
    >
      <button
        type="button"
        onClick={() => sort.press(id)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 text-left tracking-[inherit] uppercase [font:inherit] hover:text-ink-900",
          on && "text-ink-900",
        )}
      >
        {children}
        <Icon className={cn("size-3.5 flex-none", !on && "opacity-50")} aria-hidden="true" />
      </button>
    </th>
  );
}
