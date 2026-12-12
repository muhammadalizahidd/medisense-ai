import type { TabId } from "./context";

/** The four tabs a person sees. */
export type MainTab = "assessment" | "plan" | "sessions" | "review";

/** The steps inside the Assessment tab, in order. */
export const stepIds = ["areas", "assess", "interpret", "sign"] as const;
export type StepId = (typeof stepIds)[number];

/**
 * Every address the workspace answers to (?tab=…) and where it lives now. The nine names predate
 * the four tabs; treatment cards and the signing checks (ot-flow.ts) still use them, so they stay.
 */
export const places: Record<TabId, { main: MainTab; step?: StepId; anchor?: string }> = {
  scenario: { main: "assessment", step: "areas" },
  assess: { main: "assessment", step: "assess" },
  notes: { main: "assessment", step: "interpret" },
  findings: { main: "assessment", step: "interpret" },
  report: { main: "assessment", step: "sign" },
  remarks: { main: "assessment", step: "sign", anchor: "rm-final" },
  plan: { main: "plan" },
  sessions: { main: "sessions" },
  progress: { main: "review" },
};

/** The address each step opens. */
export const stepTab: Record<StepId, TabId> = {
  areas: "scenario",
  assess: "assess",
  interpret: "findings",
  sign: "report",
};

/** The address each tab opens; Assessment opens its own last step instead. */
export const mainTab: Record<Exclude<MainTab, "assessment">, TabId> = {
  plan: "plan",
  sessions: "sessions",
  review: "progress",
};
