"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { filterQuery, readFilters, type Filters } from "@/lib/admin-flow/dashboard";

const FILTER_KEYS = ["period", "d", "region", "therapy", "program", "setting", "therapist"];

/** The filters, kept in the address so a view can be refreshed, shared and carried into its lists. */
export function useFilters() {
  const query = useSearchParams();
  const filters = useMemo(() => readFilters(new URLSearchParams(query.toString())), [query]);
  const set = useCallback(
    (change: Partial<Filters>) => {
      const kept: Record<string, string> = {};
      for (const [k, v] of new URLSearchParams(window.location.search))
        if (!FILTER_KEYS.includes(k)) kept[k] = v;
      const next = filterQuery({ ...filters, ...change }, kept);
      window.history.replaceState(null, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    },
    [filters],
  );
  return { filters, set, query };
}
