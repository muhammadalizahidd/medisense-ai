import { gasLevels, intervals, type IntervalName } from "./ot-flow";
import { plannedDates } from "./plan-dates";
import type { PlanFullDto } from "./tplan";

/**
 * The treatment plan as a finished document, worked out once for the screen and the PDF: who it is
 * for, why, the goals as a table, the sessions, what happens between them, the agreement and the
 * signature. Only filled parts print; a draft says what is still to write.
 */
export type PlanBlock =
  | { kind: "text"; text: string }
  /** Label and value, two pairs to a row. */
  | { kind: "facts"; facts: [string, string][] }
  | {
      kind: "table";
      columns: { label: string; flex: number }[];
      rows: string[][];
      /** Column drawn in bold. */
      strong?: number;
    };

export type PlanPaper = {
  reference: string;
  date: string;
  title: string;
  sections: { heading: string; block: PlanBlock | null; missing: string }[];
  signature: { name: string; role: string; line: string; sentTo: string };
};

const at = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00+10:00` : value);

const short = (value: string) =>
  value
    ? new Intl.DateTimeFormat("en-AU", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "Australia/Brisbane",
      }).format(at(value))
    : "";

const time = (value: string) =>
  new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Brisbane",
  }).format(at(value));

const age = (dateOfBirth: string | null) => {
  if (!dateOfBirth) return "";
  const born = new Date(dateOfBirth);
  const now = new Date();
  const had =
    now.getMonth() > born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() >= born.getDate());
  return String(now.getFullYear() - born.getFullYear() - (had ? 0 : 1));
};

const unit = (value: string, u: string) =>
  value ? `${value}${u === "/10" ? " of 10" : u ? ` ${u}` : ""}` : "–";

export function planPaper(p: PlanFullDto): PlanPaper {
  const draft = !p.signed;
  const first = p.participant.split(" ")[0] ?? p.participant;
  const live = p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const every = intervals[p.ot.interval as IntervalName] ?? 7;
  const days = p.ot.interval === "Weekly" ? (p.ot.days ?? []) : [];
  const dates =
    p.startDate && p.ot.sessions ? plannedDates(p.startDate, p.ot.sessions, every, days) : [];
  const last = dates.at(-1);
  const review = p.reviewDate || (last ? (plannedDates(last, 2, 7)[1] ?? "") : "");
  const before = review ? dates.filter((d) => d <= review).length : 0;
  const setting = p.setting === "Home" || !p.setting ? "Home visit" : p.setting;

  const facts = (list: [string, string][]): PlanBlock | null => {
    const filled = list.filter(([, v]) => v);
    return filled.length ? { kind: "facts", facts: filled } : null;
  };
  const text = (value: string): PlanBlock | null =>
    value.trim() ? { kind: "text", text: value.trim() } : null;

  const goals: PlanBlock | null = live.length
    ? {
        kind: "table",
        columns: [
          { label: "#", flex: 0.4 },
          { label: "Goal (SMART)", flex: 3.4 },
          { label: "Measure", flex: 1.6 },
          { label: "Baseline", flex: 1 },
          { label: "Target", flex: 1 },
          { label: "By", flex: 1 },
        ],
        rows: live.map((g, i) => {
          const weeks = Number(/^(\d+) weeks?$/.exec(g.timeframe)?.[1]);
          const due =
            g.targetDate ||
            (weeks && p.startDate ? (plannedDates(p.startDate, 2, weeks * 7)[1] ?? "") : "");
          return [
            `G${i + 1}`,
            g.description,
            g.title,
            unit(g.baseline, g.unit),
            unit(g.target, g.unit),
            due ? short(due) : g.timeframe ? `Within ${g.timeframe}` : "–",
          ];
        }),
        strong: 4,
      }
    : null;

  // Written levels are part of what was agreed, so they print under the goals.
  const levels = live.flatMap((g, i) =>
    [...gasLevels]
      .reverse()
      .map((v) => ({ v, words: g.gas[String(v) as keyof typeof g.gas] }))
      .filter((x) => x.words.trim())
      .map((x) => [`G${i + 1}`, x.v > 0 ? `+${x.v}` : String(x.v), x.words]),
  );

  const interventions = [...new Set(p.interventions.map((x) => x.name))].join(" · ");

  const actions = [
    ...p.ot.actions.map((x) => [x.text, x.owner || "Not assigned", x.due ? short(x.due) : "–"]),
    ...p.ot.homeProgram.map((x) => [x, first, "Ongoing"]),
  ];

  const agreed = [
    p.informed === "Agreed"
      ? `${first} agreed to this plan, its goals and the number of sessions.`
      : "",
    p.precautions && p.riskAcknowledged
      ? `The precautions were considered in this plan: ${p.precautions}`
      : "",
    p.informedNotes,
  ]
    .filter(Boolean)
    .join(" ");

  const section = (heading: string, block: PlanBlock | null, missing = "") => ({
    heading,
    block,
    missing: draft && !block ? missing : "",
  });

  const sections = [
    section(
      "Patient",
      facts([
        ["Name", p.participant],
        ["MRN", p.participantId],
        ["Age", age(p.patient.dateOfBirth)],
        ["Program", p.patient.program],
        ["Suburb", p.patient.suburb],
        ["Setting", setting],
        ["Referrer", p.patient.referrer],
        ["GP", p.patient.gp],
      ]),
    ),
    section("Why this plan", text(p.rationale), "Say why therapy is recommended"),
    section(`${first}’s priorities`, text(p.priorities)),
    section("Goals", goals, "Add at least one goal"),
    section(
      "Goal attainment levels",
      levels.length
        ? {
            kind: "table",
            columns: [
              { label: "Goal", flex: 0.6 },
              { label: "Level", flex: 0.6 },
              { label: "What it looks like", flex: 5 },
            ],
            rows: levels,
          }
        : null,
    ),
    section(
      "Sessions",
      p.ot.sessions
        ? facts([
            [
              "Frequency",
              `${p.ot.interval || "To be set"} · ${p.ot.sessions} session${p.ot.sessions === 1 ? "" : "s"}`,
            ],
            [
              "Length",
              [p.ot.minutes ? `${p.ot.minutes} min` : "", setting].filter(Boolean).join(" · "),
            ],
            [
              "Dates",
              dates.length
                ? `${short(dates[0] ?? "")} → ${short(last ?? "")}${p.ot.time ? `, ${p.ot.time}` : ""}`
                : "",
            ],
            ["Review", review ? `${short(review)}${before ? ` (session ${before})` : ""}` : ""],
            ["Therapist", `${p.clinician} (${p.discipline})`],
            ["Delivered by", p.ot.deliveredBy.join(", ")],
          ])
        : null,
      "Set the number of sessions",
    ),
    section("Interventions", text(interventions)),
    section(
      "Actions",
      actions.length
        ? {
            kind: "table",
            columns: [
              { label: "Action", flex: 3 },
              { label: "Who", flex: 1.8 },
              { label: "Due", flex: 1 },
            ],
            rows: actions,
          }
        : null,
    ),
    section("Notes", text(p.ot.notes)),
    section("Agreement", text(agreed), `Record that ${first} agrees to the plan`),
  ].filter((s) => s.block || s.missing);

  return {
    reference: `${p.ref} · Version ${p.version}`,
    date: short(p.signed?.at ?? new Date().toISOString()),
    title: `${p.discipline} Treatment Plan`,
    sections,
    signature: {
      name: p.signed?.by ?? p.clinician,
      role: p.discipline,
      line: [
        p.registration ? `${p.registration.body} ${p.registration.number}` : "",
        p.signed ? `signed ${short(p.signed.at)}, ${time(p.signed.at)}` : "not signed yet",
      ]
        .filter(Boolean)
        .join(" · "),
      sentTo: p.sharing.shared
        ? p.sharing.recipients
            .map((x) => (x === "Participant" ? `${first} (patient app)` : x))
            .join(" · ")
        : "",
    },
  };
}
