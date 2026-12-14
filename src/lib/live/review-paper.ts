import { sampleReport, sampleTherapyOf } from "@/data/sample-report";
import type { AssessDto } from "./assess";
import { practitioner, type Discipline } from "./catalogue";
import { withUnit } from "./goal-results";
import { interventionGroups, type OtFlow } from "./ot-flow";
import type { ClinicalPaper, PaperSection } from "./report-paper";
import {
  came,
  entryOf,
  hoursDelivered,
  outcomeTitle,
  reportSignature,
  reviewedGoals,
  statusText,
} from "./review-measure";
import type { GoalDto, PlanFullDto, PlanSessionRow } from "./tplan";

/**
 * What the therapist writes at the review. The record has one comments field for it, so each part
 * is a headed line at the top of that text and the recommendations follow. It reads as plain notes
 * wherever the comments are shown (the plan's review history, for one).
 */
export type ReviewNotes = { reason: string; partly: string; tell: string[]; advice: string };

const REASON = "Reason for discharge: ";
const PARTLY = "Goals not fully met: ";
const TELL = "Report is for: ";
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();

export function readNotes(comments: string): ReviewNotes {
  const out: ReviewNotes = { reason: "", partly: "", tell: [], advice: "" };
  const lines = comments.split("\n");
  // Only headed lines at the very top are ours; anything after them is the therapist's own text.
  for (;;) {
    const line = lines[0] ?? "";
    if (line.startsWith(REASON) && !out.reason) out.reason = line.slice(REASON.length).trim();
    else if (line.startsWith(PARTLY) && !out.partly) out.partly = line.slice(PARTLY.length).trim();
    else if (line.startsWith(TELL) && !out.tell.length)
      out.tell = line.slice(TELL.length).split(", ").filter(Boolean);
    else break;
    lines.shift();
  }
  return { ...out, advice: lines.join("\n").replace(/^\n+/, "") };
}

export function writeNotes(n: ReviewNotes) {
  const head = [
    n.reason && REASON + n.reason,
    oneLine(n.partly) && PARTLY + oneLine(n.partly),
    n.tell.length > 0 && TELL + n.tell.join(", "),
  ].filter(Boolean);
  return [...head, ...(head.length && n.advice ? [""] : []), ...(n.advice ? [n.advice] : [])].join(
    "\n",
  );
}

export const reviewGoals = (p: PlanFullDto) =>
  p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));

export type GoalOutcome = "Met" | "Partly met" | "Not met" | "Scored" | "Not scored";

/** The final score against the goal's own numbers. Arithmetic only, never a clinical judgement. */
export function goalOutcome(
  g: Pick<GoalDto, "unit" | "baseline" | "target">,
  score: number | undefined,
): GoalOutcome {
  if (score === undefined) return "Not scored";
  // Scores are out of 10, so they can't be compared with a goal in minutes or metres.
  if (g.unit !== "/10" || !g.target) return "Scored";
  if (score >= Number(g.target)) return "Met";
  return g.baseline && score > Number(g.baseline) ? "Partly met" : "Not met";
}

/** The equipment and home changes the plan's goals called for. */
export function equipmentOf(p: PlanFullDto) {
  const kinds = [
    ...(interventionGroups.Equipment ?? []),
    ...(interventionGroups["Change the environment"] ?? []),
  ];
  return p.interventions.filter((x) => kinds.includes(x.name));
}

export const reviewName = (r: OtFlow["review"]) =>
  r.outcome === "Discharge" ? "Discharge report" : "Progress review report";

/** What the sessions add up to, for the summary card and the report. */
export function episodeFacts(p: PlanFullDto, sessions: PlanSessionRow[]) {
  const attended = sessions.filter(came);
  const last = attended.at(-1);
  return {
    attended: attended.length,
    planned: p.ot.sessions ?? sessions.length,
    missed: sessions.filter((s) => s.attendance === "No Show").length,
    recorded: sessions.filter((s) => s.recording === "Available").length,
    unsigned: attended.filter((s) => !["Signed", "Amended"].includes(s.record)).length,
    first: attended[0] ?? null,
    last: last ? { visit: last, n: sessions.indexOf(last) + 1 } : null,
  };
}

const day = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Australia/Brisbane",
      }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+10:00` : iso))
    : "";

export type ReviewPaper = {
  clinical: ClinicalPaper;
  sections: PaperSection[];
  /** One row per goal: goal, baseline, at review, target, status. */
  results: string[][];
};

export const resultHeads = ["Goal", "Baseline", "At review", "Target", "Status"];

/**
 * The progress or discharge report: the sessions delivered, each goal's progress, the measures, the
 * therapist's summary and the recommendation. The page and the PDF are both drawn from this.
 */
export function reviewPaper(
  a: AssessDto,
  p: PlanFullDto,
  sessions: PlanSessionRow[],
  review: OtFlow["review"],
): ReviewPaper {
  const therapy = sampleTherapyOf(p.discipline);
  const sample = sampleReport(therapy);
  const notes = readNotes(review.comments);
  const leaving = review.outcome === "Discharge";
  const signed = reportSignature(review);
  const facts = episodeFacts(p, sessions);
  const goals = reviewedGoals(p, review, sessions);
  const version = review.snapshot?.version ?? p.version;
  const kind = leaving ? "discharge report" : "progress report";

  const held = facts.attended + facts.missed;
  const minutes = p.ot.minutes ? `, ${p.ot.minutes} minutes each` : "";
  const hours = Math.round(hoursDelivered(sessions) * 100) / 100;
  const kit = equipmentOf(p).map((x) => x.name);
  const list = (xs: string[]) => xs.join(", ").toLowerCase();
  const supports = [
    `${held} of ${facts.planned} planned sessions (${facts.attended} attended, ${facts.missed} did not attend)${minutes} — ${hours} hours.`,
    p.interventions.length > 0 &&
      `Provided: ${list([...new Set(p.interventions.map((x) => x.name))])}.`,
    kit.length > 0 && `Equipment and home changes: ${list(kit)}.`,
    p.ot.homeProgram.length > 0 && `Home program: ${p.ot.homeProgram.join(", ")}.`,
  ];

  const results = goals.map((g, i) => {
    const e = entryOf(review, g.id);
    return [
      `G${i + 1} ${g.title}`,
      withUnit(g.baseline, g.unit),
      withUnit(e.measured, g.unit),
      withUnit(g.target, g.unit),
      statusText(g, review, facts.attended, facts.planned),
    ];
  });
  const why = goals.flatMap((g, i) => {
    const e = entryOf(review, g.id);
    return [
      e.conditions && `G${i + 1}: ${e.conditions}`,
      e.decision === "Stop" && e.wording && `G${i + 1} stopped: ${e.wording}`,
    ].filter(Boolean) as string[];
  });

  const copm = goals.flatMap((g, i) => {
    const r = review.rescore[g.id];
    if (r?.p === undefined && r?.s === undefined) return [];
    const from = g.unit === "/10" && g.baseline ? `${g.baseline} → ` : "";
    const parts = [
      r.p !== undefined && `performance ${from}${r.p}`,
      r.s !== undefined && `satisfaction ${r.s}`,
    ].filter(Boolean);
    return [`G${i + 1} COPM ${parts.join("; ")}.`];
  });

  const next = review.snapshot?.nextReview;
  const changes = goals.flatMap((g, i) => {
    const e = entryOf(review, g.id);
    if (e.decision !== "Modify") return [];
    const to = [e.wording, e.target && `target ${withUnit(e.target, g.unit)}`].filter(Boolean);
    return [`G${i + 1} becomes: ${to.join(", ")}${e.by ? ` by ${day(e.by)}` : ""}.`];
  });
  const recommendation = review.outcome
    ? [
        `${outcomeTitle(review.outcome, version)}.`,
        leaving && notes.reason && `Reason: ${notes.reason}.`,
        ...changes,
        ...p.ot.actions.map((x) => `${x.text} (${x.owner || "not assigned"}).`),
        !leaving && next && `Next review ${day(next)}.`,
        notes.tell.length > 0 && `This report is for: ${notes.tell.join(", ")}.`,
      ]
    : [];

  const section = (
    key: string,
    heading: string,
    lines: (string | false | undefined)[],
  ): PaperSection => ({
    key,
    heading,
    intro: null,
    body: review.sections?.[key]?.body ?? lines.filter(Boolean).join("\n"),
    prompts: [],
  });
  const sections = [
    section("supports", "Supports delivered", supports),
    section("goals", "Progress against goals", [
      notes.partly && `Goals not fully met: ${notes.partly}`,
      ...why,
    ]),
    section(
      "measures",
      "Standardised measures",
      copm.length ? copm : ["No standardised measures were repeated at this review."],
    ),
    section("summary", "Summary", [notes.advice]),
    section("recommendation", "Recommendation", recommendation),
  ];

  const dob = a.profile.dateOfBirth;
  const from = a.signed?.at ?? facts.first?.start ?? "";
  const to = review.signed?.at ?? new Date().toISOString();
  return {
    sections,
    results,
    clinical: {
      organisation: [
        "Medisense Allied Health",
        sample.address.slice(0, 2).join(", "),
        [sample.address[2], sample.website.href.replace(/^https?:\/\//, "")]
          .filter(Boolean)
          .join(" · "),
      ],
      title: `${p.discipline} ${kind}`,
      details: [
        ["Name", p.participant, "MRN", p.participantId],
        ["Program", a.profile.program || (dob ? "" : p.support), "Plan", `${p.ref} v${version}`],
        [
          "Period",
          from ? `${day(from)} – ${day(to)}` : "",
          "Report date",
          day(signed?.at ?? new Date().toISOString()),
        ],
      ],
      signature: {
        name: signed?.by ?? p.clinician,
        role: practitioner[p.discipline as Discipline] ?? "Therapist",
        body: a.registration?.body || "Ahpra",
        number: a.registration?.number || "Not recorded",
        signed: signed ? day(signed.at) : "Not signed yet",
      },
      footnote:
        "This report contains confidential health information. Share only with the people it is for.",
    },
  };
}

/** What the report must say before it can be signed. */
export function reportChecks(paper: ReviewPaper, sessions: PlanSessionRow[]) {
  const written = (key: string) => Boolean(paper.sections.find((s) => s.key === key)?.body.trim());
  return [
    { name: "Supports delivered (from sessions)", ok: sessions.some(came) },
    { name: "Results for every goal", ok: paper.results.every((r) => r[2] !== "–") },
    { name: "Summary written", ok: written("summary") },
    { name: "Recommendation and reason", ok: written("recommendation") },
  ];
}
