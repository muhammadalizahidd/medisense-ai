"use client";

import { useState } from "react";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { SearchField } from "@/components/ui/search-field";
import {
  DISCIPLINES,
  PROGRAMS,
  SERVICE_NAME,
  type Discipline,
  type FlowState,
  type Program,
} from "@/lib/admin-flow/types";

export type QueueRow = {
  patient: string;
  program?: string | null;
  discipline?: string | null;
  therapistId?: string | null;
  /** Anything else the search box should find. */
  words?: string;
};

/** The same filters above every Work and approvals list: program, therapy, therapist and a search. */
export function useQueueFilters(state: FlowState) {
  const [program, setProgram] = useState<Program[]>([]);
  const [therapy, setTherapy] = useState<Discipline[]>([]);
  const [therapist, setTherapist] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  return {
    program,
    setProgram,
    therapy,
    setTherapy,
    therapist,
    setTherapist,
    query,
    setQuery,
    on: !!(program.length || therapy.length || therapist.length || q),
    clear: () => {
      setProgram([]);
      setTherapy([]);
      setTherapist([]);
      setQuery("");
    },
    match: (r: QueueRow) => {
      const t = state.therapists.find((x) => x.id === r.therapistId);
      return (
        fits(program, r.program) &&
        fits(therapy, r.discipline ?? t?.discipline) &&
        fits(therapist, r.therapistId) &&
        (!q || `${r.patient} ${t?.name ?? ""} ${r.words ?? ""}`.toLowerCase().includes(q))
      );
    },
  };
}

export function QueueFilters({
  state,
  f,
  hide = [],
  placeholder = "Patient or therapist",
}: {
  state: FlowState;
  f: ReturnType<typeof useQueueFilters>;
  /** Filters this list's records can't answer. */
  hide?: ("program" | "therapy" | "therapist")[];
  placeholder?: string;
}) {
  const team = state.therapists
    .filter((t) => t.status !== "invited" && t.status !== "inactive")
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchField
        label="Search this list"
        placeholder={placeholder}
        value={f.query}
        onChange={(e) => f.setQuery(e.target.value)}
        className="w-44 max-w-full max-sm:w-full"
      />
      {!hide.includes("program") && (
        <MultiSelect
          chip
          prefix="Program"
          aria-label="Program"
          value={f.program}
          onChange={f.setProgram}
        >
          {PROGRAMS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </MultiSelect>
      )}
      {!hide.includes("therapy") && (
        <MultiSelect
          chip
          prefix="Therapy"
          aria-label="Therapy"
          value={f.therapy}
          onChange={f.setTherapy}
        >
          {DISCIPLINES.filter((d) => team.some((t) => t.discipline === d)).map((d) => (
            <option key={d} value={d}>
              {SERVICE_NAME[d]}
            </option>
          ))}
        </MultiSelect>
      )}
      {!hide.includes("therapist") && (
        <MultiSelect
          chip
          prefix="Therapist"
          aria-label="Therapist"
          value={f.therapist}
          onChange={f.setTherapist}
        >
          {team.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </MultiSelect>
      )}
      {f.on && (
        <button
          type="button"
          onClick={f.clear}
          className="min-h-8 cursor-pointer px-1.5 text-small font-semibold text-accent"
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
