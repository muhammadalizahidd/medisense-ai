"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { pageButtons, pageWindow } from "@/lib/live/table";

export type SortValue = string | number | null | undefined;

export interface DataColumn<R> {
  key: string;
  label: string;
  align?: "left" | "right";
  /** 1 always shows; 2 hides on phones (in the stacked card); 3 also hides under 1024px. */
  priority?: 1 | 2 | 3;
  render: (row: R) => ReactNode;
  /** Makes the column sortable. */
  sort?: (row: R) => SortValue;
  /** The Total row's cell for this column. */
  total?: ReactNode;
  className?: string;
}

const compare = (a: SortValue, b: SortValue) => {
  if (a === b) return 0;
  if (a === null || a === undefined || a === "") return 1;
  if (b === null || b === undefined || b === "") return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en-AU", { numeric: true });
};

/**
 * The report table: search, a tinted header with sort arrows, an optional icon per row, a bold
 * Total row and pagination. Under 768px each row becomes a card.
 */
export function DataTable<R>({
  rows,
  columns,
  rowKey,
  label,
  searchText,
  searchPlaceholder = "Search",
  toolbar,
  leading,
  trailing,
  onRowClick,
  totalLabel = "Total",
  pageSizes = [10, 25, 50, 100],
  initialPageSize,
  empty,
  minWidth = 720,
}: {
  rows: readonly R[];
  columns: DataColumn<R>[];
  rowKey: (row: R, index: number) => string;
  /** Read by screen readers as the table's name. */
  label: string;
  /** Turns on the search box; the text a row is matched against. */
  searchText?: (row: R) => string;
  searchPlaceholder?: string;
  /** Controls on the right of the toolbar (filters, export buttons). */
  toolbar?: ReactNode;
  /** An icon or avatar before the first column's content. */
  leading?: (row: R) => ReactNode;
  /** A last, unlabelled cell (Open, a ⋯ menu). */
  trailing?: (row: R) => ReactNode;
  onRowClick?: (row: R) => void;
  totalLabel?: string;
  pageSizes?: number[];
  initialPageSize?: number;
  empty?: ReactNode;
  minWidth?: number;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [size, setSize] = useState(initialPageSize ?? pageSizes[0] ?? 10);
  const [page, setPage] = useState(1);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found =
      q && searchText ? rows.filter((r) => searchText(r).toLowerCase().includes(q)) : rows;
    const col = sort ? columns.find((c) => c.key === sort.key) : undefined;
    if (!sort || !col?.sort) return found;
    const by = col.sort;
    const sorted = [...found].sort((a, b) => compare(by(a), by(b)));
    return sort.dir === "desc" ? sorted.reverse() : sorted;
  }, [rows, query, searchText, sort, columns]);

  const w = pageWindow(shown.length, page, size);
  const hasTotal = columns.some((c) => c.total !== undefined);
  const hideClass = (p: DataColumn<R>["priority"]) =>
    p === 3 ? "max-lg:hidden" : p === 2 ? "max-md:hidden" : "";

  const toggle = (key: string) => {
    setSort((s) =>
      s?.key === key ? { key, dir: s.dir === "desc" ? "asc" : "desc" } : { key, dir: "desc" },
    );
    setPage(1);
  };

  return (
    <div className="flex min-w-0 flex-col">
      {(searchText || toolbar) && (
        <div className="flex flex-wrap items-center gap-3 px-5 pb-3">
          {searchText && (
            <label className="flex h-9 w-full max-w-sm items-center gap-2 rounded-control border border-border-strong bg-surface px-3 focus-within:shadow-focus">
              <Search className="size-4 flex-none text-ink-500" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
              />
            </label>
          )}
          {toolbar && <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}
      {shown.length === 0 ? (
        <div className="mx-5 mb-5 rounded-card border border-dashed border-border-strong px-6 py-8 text-center text-small text-ink-700">
          {query ? `Nothing matches “${query}”.` : (empty ?? "Nothing to show.")}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto px-5">
            <table
              aria-label={label}
              className="table-stack w-full border-separate border-spacing-0 text-small md:min-w-(--table-min)"
              style={{ ["--table-min" as string]: `${minWidth}px` }}
            >
              <thead>
                <tr>
                  {columns.map((c, i) => {
                    const active = sort?.key === c.key;
                    const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                    return (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={
                          active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
                        }
                        className={cn(
                          "bg-accent-wash px-3 py-2.5 text-caption font-semibold whitespace-nowrap text-ink-900",
                          i === 0 && "rounded-l-control pl-4",
                          i === columns.length - 1 && !trailing && "rounded-r-control pr-4",
                          c.align === "right" ? "text-right" : "text-left",
                          hideClass(c.priority),
                        )}
                      >
                        {c.sort ? (
                          <button
                            type="button"
                            onClick={() => toggle(c.key)}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1 hover:text-accent",
                              c.align === "right" && "flex-row-reverse",
                            )}
                          >
                            {c.label}
                            <Icon
                              className={cn("size-3.5", active ? "text-accent" : "text-ink-400")}
                              aria-hidden="true"
                            />
                          </button>
                        ) : (
                          c.label
                        )}
                      </th>
                    );
                  })}
                  {trailing && (
                    <th scope="col" className="rounded-r-control bg-accent-wash px-3 py-2.5 pr-4">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.slice(w.start, w.end).map((r, ri) => (
                  <tr
                    key={rowKey(r, w.start + ri)}
                    onClick={onRowClick ? () => onRowClick(r) : undefined}
                    className={cn(
                      "transition-colors duration-(--duration-fast) hover:bg-canvas",
                      onRowClick && "cursor-pointer",
                    )}
                  >
                    {columns.map((c, i) => (
                      <td
                        key={c.key}
                        data-label={i === 0 ? undefined : c.label}
                        className={cn(
                          "border-b border-border px-3 py-3 align-middle text-ink-900",
                          i === 0 && "pl-4",
                          c.align === "right" && "text-right tabular-nums",
                          hideClass(c.priority),
                          c.className,
                        )}
                      >
                        {i === 0 && leading ? (
                          <span className="flex items-center gap-3">
                            {leading(r)}
                            <span className="min-w-0">{c.render(r)}</span>
                          </span>
                        ) : (
                          c.render(r)
                        )}
                      </td>
                    ))}
                    {trailing && (
                      <td
                        className="border-b border-border px-3 py-3 pr-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {trailing(r)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              {hasTotal && (
                <tfoot>
                  <tr className="font-semibold text-ink-900">
                    {columns.map((c, i) => (
                      <td
                        key={c.key}
                        data-label={i === 0 ? undefined : c.label}
                        className={cn(
                          "bg-accent-wash-strong px-3 py-3 tabular-nums",
                          i === 0 && "rounded-l-control pl-4 text-body",
                          i === columns.length - 1 && !trailing && "rounded-r-control pr-4",
                          c.align === "right" && "text-right",
                          hideClass(c.priority),
                        )}
                      >
                        {i === 0 ? totalLabel : (c.total ?? "")}
                      </td>
                    ))}
                    {trailing && <td className="rounded-r-control bg-accent-wash-strong pr-4" />}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 text-small text-ink-700">
            <span>
              Showing {w.from} to {w.to} of {w.total} {w.total === 1 ? "entry" : "entries"}
            </span>
            <span className="ml-auto flex items-center gap-2">
              <span className="text-ink-500 max-sm:hidden">Rows per page</span>
              <span className="w-20">
                <Select
                  aria-label="Rows per page"
                  className="h-8"
                  value={String(size)}
                  onChange={(e) => {
                    setSize(Number(e.target.value));
                    setPage(1);
                  }}
                >
                  {pageSizes.map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </Select>
              </span>
            </span>
            {w.pages > 1 && (
              <nav aria-label={`${label} pages`} className="flex items-center gap-1">
                <PageButton label="First page" disabled={w.page === 1} onClick={() => setPage(1)}>
                  <ChevronsLeft className="size-4" aria-hidden="true" />
                </PageButton>
                <PageButton
                  label="Previous page"
                  disabled={w.page === 1}
                  onClick={() => setPage(w.page - 1)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </PageButton>
                {pageButtons(w.page, w.pages).map((n, i) =>
                  n === null ? (
                    <span key={`gap-${i}`} className="px-1 text-ink-500" aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <PageButton
                      key={n}
                      label={`Page ${n}`}
                      current={n === w.page}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </PageButton>
                  ),
                )}
                <PageButton
                  label="Next page"
                  disabled={w.page === w.pages}
                  onClick={() => setPage(w.page + 1)}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </PageButton>
                <PageButton
                  label="Last page"
                  disabled={w.page === w.pages}
                  onClick={() => setPage(w.pages)}
                >
                  <ChevronsRight className="size-4" aria-hidden="true" />
                </PageButton>
              </nav>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

function PageButton({
  label,
  current = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  current?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? "page" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-8 cursor-pointer items-center justify-center rounded-control border text-small font-semibold tabular-nums transition-colors duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-40",
        current
          ? "border-accent-fill bg-accent-fill text-on-accent"
          : "border-border-strong bg-surface text-ink-700 hover:bg-canvas",
      )}
    >
      {children}
    </button>
  );
}
