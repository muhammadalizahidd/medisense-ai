import { settingOf } from "@/components/ui/care-tags";
import { programs, type Program } from "@/lib/live/program";
import type { WorkspaceDto, WsVisit } from "@/lib/live/workspace";

export type TodayFilters = { program: Program | "all"; therapy: string; setting: string };

export function filtersFrom(params: URLSearchParams): TodayFilters {
  const program = programs.find((p) => p === params.get("program")) ?? "all";
  return {
    program,
    therapy: params.get("therapy") ?? "all",
    setting: params.get("setting") ?? "all",
  };
}

/** Whether something belonging to this patient and therapy passes the two filters they can carry. */
export function matches(
  data: WorkspaceDto,
  filters: TodayFilters,
  item: { clientId?: string | null; discipline?: string },
) {
  if (filters.program !== "all") {
    if (!item.clientId || data.programs[item.clientId] !== filters.program) return false;
  }
  return filters.therapy === "all" || !item.discipline || item.discipline === filters.therapy;
}

export const matchesVisit = (data: WorkspaceDto, filters: TodayFilters, v: WsVisit) =>
  matches(data, filters, v) && (filters.setting === "all" || settingOf(v.mode) === filters.setting);

const gone = new Set(["cancelled", "late-cancelled", "rescheduled"]);
export const stillOn = (v: WsVisit) => !gone.has(v.status);
