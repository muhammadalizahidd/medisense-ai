import type { Program } from "@/lib/live/program";

export type TaskPatient = {
  clientId: string;
  name: string;
  program: Program | null;
  needs: { id: string; discipline: string }[];
  /** Therapists on this patient's care team. */
  team: string[];
  nextVisit: string | null;
  links: string[];
  consent: string | null;
};

export type TaskOptions = {
  participants: TaskPatient[];
  staff: { id: string; name: string; role: string }[];
};

export const adminOwner = (options: TaskOptions) =>
  options.staff.find((s) => s.name === "Jo Marsh") ??
  options.staff.find((s) => s.role !== "Clinician");
