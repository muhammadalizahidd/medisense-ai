"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Eye,
  GripVertical,
  Library,
  Pencil,
  Send,
  ShieldAlert,
  Target,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import type { GoalDto, PlanRow } from "@/lib/live/tplan";
import { ErrorNote, Skeleton } from "./bits";
import { dueAtOf, isoDay } from "./follow-ups/dates";
import { adminOwner, type TaskOptions } from "./follow-ups/options";
import { ops } from "./ops-bits";

/* Home program builder: activities linked to the plan's goals, three short steps each, then sent
   to the family. Once sent it can't be changed; the next week is a new program. The draft is kept
   in this browser; sending creates the delivery task for admin. */

type Activity = {
  id: string;
  title: string;
  area: string;
  ages: string;
  steps: string[];
  often: string;
  long: string;
  records: string;
  safety: string;
  goal: string;
};

const library: Activity[] = [
  {
    id: "dress",
    title: "Dressing race",
    area: "Self-care",
    ages: "5–10",
    steps: [
      "Use the picture schedule on the bedroom door.",
      "Set a 10-minute timer. They dress on their own.",
      "Help only with buttons at the back. Praise each step.",
    ],
    often: "School mornings",
    long: "10 min",
    records: "Minutes taken",
    safety: "Leave 5 minutes extra on busy mornings",
    goal: "dress",
  },
  {
    id: "flamingo",
    title: "Flamingo game",
    area: "Balance",
    ages: "4–10",
    steps: [
      "Stand next to a wall or chair they can touch.",
      "Count out loud while they stand on one leg.",
      "3 turns on each leg. Swap if they wobble.",
    ],
    often: "Every day",
    long: "5 min",
    records: "Best time, each leg",
    safety: "Bare feet on carpet · never on a balance cushion",
    goal: "leg",
  },
  {
    id: "snake",
    title: "Cut the snake",
    area: "Fine motor",
    ages: "5–9",
    steps: [
      "Draw 5 wavy lines on card.",
      "They cut along each line with child scissors.",
      "Count how many stay on the line.",
    ],
    often: "3 times a week",
    long: "10 min",
    records: "Lines on target, out of 5",
    safety: "Child-safe scissors, seated at the table",
    goal: "cut",
  },
  {
    id: "hop",
    title: "Hopscotch on tape",
    area: "Balance",
    ages: "5–10",
    steps: [
      "Stick a hopscotch grid on the floor with tape.",
      "Hop through on one foot, then the other.",
      "Count the squares reached without stopping.",
    ],
    often: "3 times a week",
    long: "10 min",
    records: "Squares reached",
    safety: "Clear the floor of toys and rugs",
    goal: "leg",
  },
  {
    id: "button",
    title: "Button-up challenge",
    area: "Self-care",
    ages: "5–10",
    steps: [
      "Lay out a shirt with large buttons.",
      "They do up each button while you time it.",
      "Try to beat yesterday’s time.",
    ],
    often: "Every day",
    long: "5 min",
    records: "Time taken",
    safety: "Practise before school, not when rushed",
    goal: "dress",
  },
  {
    id: "collage",
    title: "Collage from magazines",
    area: "Fine motor",
    ages: "5–12",
    steps: [
      "Pick 5 pictures from a magazine.",
      "Tear or cut them out.",
      "Glue them into a collage.",
    ],
    often: "Twice a week",
    long: "15 min",
    records: "Pieces cut",
    safety: "Child-safe scissors, seated at the table",
    goal: "cut",
  },
];

const areas = ["For goals", "Self-care", "Movement", "Fine motor", "Sensory"] as const;
const areaOf: Record<string, string> = { Balance: "Movement" };

type Saved = {
  ids: string[];
  edits: Record<string, Partial<Activity>>;
  custom: Activity[];
  app: boolean;
  pdf: boolean;
  translated: boolean;
  start: string;
  end: string;
  sentAt: string;
};

const blankSaved = (start: string, end: string): Saved => ({
  ids: library.slice(0, 3).map((a) => a.id),
  edits: {},
  custom: [],
  app: true,
  pdf: true,
  translated: false,
  start,
  end,
  sentAt: "",
});

function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <h2 className="mb-3 flex items-center gap-2 text-section text-ink-900">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control bg-sunken px-3 py-2">
      <p className="label-caps text-ink-500">{label}</p>
      <p className="text-small text-ink-900">{value}</p>
    </div>
  );
}

export function HomeProgram({ clientId, base }: { clientId: string; base: string }) {
  const { user } = useSession();
  const now = useNow();
  const tasks = useResource<{ rows: TaskRow[]; options: TaskOptions }>(
    "/api/care/coordination",
    (e) => e.type === "care",
  );
  const plans = useResource<{ rows: PlanRow[] }>(`/api/care/plans?clientId=${clientId}`);
  const mine = plans.data?.rows.find((r) => r.id && r.state === "Active") ?? null;
  const detail = useResource<{ plan: { goals: GoalDto[]; version: number } }>(
    mine?.id ? `/api/care/plans/${mine.id}` : null,
  );
  const goals = detail.data?.plan.goals ?? [];
  const key = `medisense-home-program-${clientId}`;
  const [s, setS] = useState<Saved | null>(null);
  const [filter, setFilter] = useState<(typeof areas)[number]>("For goals");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (now === null) return;
    let next = blankSaved(isoDay(now + 2 * 86_400_000), isoDay(now + 9 * 86_400_000));
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) next = { ...next, ...(JSON.parse(raw) as Partial<Saved>) };
    } catch {
      /* an unreadable draft is ignored */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved draft once the clock is known
    setS(next);
  }, [key, now]);

  const patient = tasks.data?.options.participants.find((p) => p.clientId === clientId);
  const admin = tasks.data ? adminOwner(tasks.data.options) : undefined;
  const first = patient?.name.split(" ")[0] ?? "the patient";
  const all = useMemo(() => [...library, ...(s?.custom ?? [])], [s?.custom]);
  const added = useMemo(
    () =>
      (s?.ids ?? [])
        .map((id) => all.find((a) => a.id === id))
        .filter((a): a is Activity => Boolean(a))
        .map((a) => ({ ...a, ...(s?.edits[a.id] ?? {}) })),
    [s, all],
  );

  if ((tasks.error && !tasks.data) || (plans.error && !plans.data))
    return <ErrorNote message={tasks.error ?? plans.error ?? ""} onRetry={tasks.reload} />;
  if (!tasks.data || !plans.data || !s) return <Skeleton className="h-[640px]" />;

  const locked = Boolean(s.sentAt);
  const patch = (p: Partial<Saved>) => {
    const next = { ...s, ...p };
    setS(next);
    window.localStorage.setItem(key, JSON.stringify(next));
  };
  const goalFor = (a: Activity) =>
    a.goal
      ? (goals.find((x) => `${x.title} ${x.description}`.toLowerCase().includes(a.goal)) ?? null)
      : null;
  const anyLinked = all.some((a) => goalFor(a));
  const shown = all.filter((a) => {
    if (query && !`${a.title} ${a.area}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (filter === "For goals") return Boolean(goalFor(a)) || !anyLinked;
    return (areaOf[a.area] ?? a.area) === filter;
  });
  const toggle = (id: string) =>
    patch({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id] });
  const move = (id: string, dir: -1 | 1) => {
    const i = s.ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= s.ids.length) return;
    const ids = [...s.ids];
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    patch({ ids });
  };
  const writeOwn = () => {
    const id = `own-${Date.now()}`;
    const a: Activity = {
      id,
      title: "New activity",
      area: "Self-care",
      ages: "",
      steps: ["", "", ""],
      often: "Every day",
      long: "10 min",
      records: "Minutes taken",
      safety: "",
      goal: "",
    };
    patch({ custom: [...s.custom, a], ids: [...s.ids, id] });
    setEditing(id);
  };
  const edit = (id: string, p: Partial<Activity>) =>
    patch({ edits: { ...s.edits, [id]: { ...s.edits[id], ...p } } });

  const cur: Saved = s;
  async function send() {
    if (!patient || !admin || !user || added.length === 0) return;
    setBusy(true);
    const res = await ops(
      "/api/care/coordination",
      {
        title: `Send home program to ${first}’s family`,
        category: "Patient Communication",
        clientId,
        needId: patient.needs[0]?.id ?? "",
        assigneeId: admin.id,
        priority: "Normal",
        dueAt: dueAtOf(cur.start),
        noDue: false,
        reminder: "24h Before",
        visibility: "Care Team",
        instructions: [
          `Starts ${cur.start} · until ${cur.end} · ${[cur.app && "in the app", cur.pdf && "PDF by email", cur.translated && "translated copy"].filter(Boolean).join(", ") || "no channel chosen"}`,
          ...added.map(
            (a, i) =>
              `${i + 1}. ${a.title} · ${a.often} · ${a.long} · ${a.steps.filter(Boolean).join(" / ")}`,
          ),
        ].join("\n"),
        checklist: [],
        open: true,
        urgentDetail: "",
        followUp: { kind: "Home program", ref: "Home program builder", refNote: "" },
      },
      `Home program sent to ${first}’s family`,
    );
    setBusy(false);
    if (res) patch({ sentAt: new Date().toISOString() });
  }

  const blockers = [
    added.length === 0 ? "Add at least one activity." : "",
    !s.app && !s.pdf ? "Choose the app, a PDF, or both." : "",
    s.end < s.start ? "The end date is before the start date." : "",
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`${base}/patients/${clientId}?tab=documents`}
            className="inline-flex items-center gap-1.5 text-small text-ink-500 hover:text-ink-900"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" /> {patient?.name ?? "Patient"} ·
            Documents
          </Link>
          <h1 className="mt-1 text-title font-bold text-ink-900">Home program</h1>
          <p className="text-small text-ink-500">
            {patient?.name ?? "Patient"}
            {mine ? ` · plan ${mine.ref}` : ""} · OT with {user?.name ?? "you"} ·{" "}
            <span className={locked ? "text-healthy" : "font-semibold text-watch"}>
              {locked ? "Sent" : "Draft"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={locked} onClick={() => patch({})}>
            Save draft
          </Button>
          <Button onClick={() => setPreview((v) => !v)}>
            <Eye className="size-4" aria-hidden="true" /> Preview as family
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={locked || blockers.length > 0}
            onClick={() => void send()}
          >
            <Send className="size-4" aria-hidden="true" /> Send to family
          </Button>
        </div>
      </header>
      {blockers.length > 0 && !locked && <p className="text-caption text-ink-500">{blockers[0]}</p>}
      {locked && (
        <p
          role="status"
          className="rounded-control border border-healthy bg-healthy-bg px-3 py-2 text-small text-healthy"
        >
          Sent. It can’t be changed after sending · make a new week instead.
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)_320px]">
        <Panel title="Activity library" icon={<Library className="size-4" aria-hidden="true" />}>
          <input
            className={inputClass}
            placeholder="Search activities"
            aria-label="Search activities"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div role="radiogroup" aria-label="Activity area" className="mt-3 flex flex-wrap gap-1.5">
            {areas.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={filter === a}
                onClick={() => setFilter(a)}
                className={cn(
                  "rounded-full border px-3 py-1 text-caption font-semibold",
                  filter === a
                    ? "border-select bg-select text-on-select"
                    : "border-border-strong text-ink-900 hover:bg-sunken",
                )}
              >
                {a === "For goals" ? `For ${first}’s goals` : a}
              </button>
            ))}
          </div>
          <ul className="mt-3 divide-y divide-border">
            {shown.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-small font-semibold text-ink-900">{a.title}</p>
                  <p className="text-caption text-ink-500">
                    {a.area}
                    {a.ages ? ` · ages ${a.ages}` : ""}
                  </p>
                </div>
                {s.ids.includes(a.id) ? (
                  <span className="rounded-control bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
                    Added
                  </span>
                ) : (
                  <Button size="sm" disabled={locked} onClick={() => toggle(a.id)}>
                    + Add
                  </Button>
                )}
              </li>
            ))}
            {shown.length === 0 && (
              <li className="py-3 text-small text-ink-500">Nothing matches.</li>
            )}
          </ul>
          <button
            type="button"
            disabled={locked}
            onClick={writeOwn}
            className="mt-3 text-small font-semibold text-accent hover:underline disabled:text-ink-500"
          >
            + Write your own activity
          </button>
        </Panel>

        <div className="flex flex-col gap-3">
          {added.map((a, i) => {
            const g = goalFor(a);
            const open = editing === a.id && !locked;
            return (
              <article key={a.id} className="rounded-card border border-border bg-surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {open ? (
                      <input
                        className={cn(inputClass, "font-semibold")}
                        value={a.title}
                        aria-label="Activity title"
                        onChange={(e) => edit(a.id, { title: e.target.value })}
                      />
                    ) : (
                      <h3 className="text-section text-ink-900">
                        {i + 1}. {a.title}
                      </h3>
                    )}
                    {g && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
                        <Target className="size-3.5" aria-hidden="true" />
                        {g.title}
                        {g.baseline && g.target ? ` · ${g.baseline} → ${g.target}` : ""}
                      </p>
                    )}
                  </div>
                  {!locked && (
                    <div className="flex flex-none items-center gap-1">
                      <button
                        type="button"
                        aria-label="Move up"
                        onClick={() => move(a.id, -1)}
                        className="rounded-control p-1.5 text-ink-500 hover:bg-sunken"
                      >
                        <GripVertical className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Edit activity"
                        onClick={() => setEditing(open ? null : a.id)}
                        className="rounded-control p-1.5 text-ink-500 hover:bg-sunken"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove activity"
                        onClick={() => toggle(a.id)}
                        className="rounded-control p-1.5 text-ink-500 hover:bg-sunken"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
                {open ? (
                  <div className="mt-3 flex flex-col gap-2">
                    {a.steps.map((st, k) => (
                      <input
                        key={k}
                        className={inputClass}
                        value={st}
                        aria-label={`Step ${k + 1}`}
                        placeholder={`Step ${k + 1}`}
                        onChange={(e) =>
                          edit(a.id, {
                            steps: a.steps.map((x, j) => (j === k ? e.target.value : x)),
                          })
                        }
                      />
                    ))}
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        className={inputClass}
                        value={a.often}
                        aria-label="How often"
                        onChange={(e) => edit(a.id, { often: e.target.value })}
                      />
                      <input
                        className={inputClass}
                        value={a.long}
                        aria-label="How long"
                        onChange={(e) => edit(a.id, { long: e.target.value })}
                      />
                      <input
                        className={inputClass}
                        value={a.records}
                        aria-label="What the family records"
                        onChange={(e) => edit(a.id, { records: e.target.value })}
                      />
                    </div>
                    <input
                      className={inputClass}
                      value={a.safety}
                      aria-label="Safety tip"
                      placeholder="Safety tip"
                      onChange={(e) => edit(a.id, { safety: e.target.value })}
                    />
                  </div>
                ) : (
                  <>
                    <ol className="mt-3 list-decimal pl-5 text-body text-ink-900">
                      {a.steps.filter(Boolean).map((st) => (
                        <li key={st}>{st}</li>
                      ))}
                    </ol>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <Fact label="How often" value={a.often} />
                      <Fact label="How long" value={a.long} />
                      <Fact
                        label={`${first} records`.replace("the patient", "Family")}
                        value={a.records}
                      />
                    </div>
                    {a.safety && (
                      <p className="mt-3 flex items-center gap-1.5 text-small text-watch">
                        <ShieldAlert className="size-4" aria-hidden="true" /> {a.safety}
                      </p>
                    )}
                  </>
                )}
              </article>
            );
          })}
          {!locked && (
            <div className="rounded-card border border-dashed border-border-strong p-5 text-center text-small text-ink-500">
              Add an activity from the library or{" "}
              <button
                type="button"
                onClick={writeOwn}
                className="font-semibold text-accent hover:underline"
              >
                write your own
              </button>{" "}
              · 3 is a good number for a week
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Panel title="Send to the family" icon={<Send className="size-4" aria-hidden="true" />}>
            <dl className="divide-y divide-border text-small">
              <div className="flex justify-between py-2">
                <dt className="text-ink-500">To</dt>
                <dd className="font-semibold text-ink-900">{first}’s family contact</dd>
              </div>
              <label className="flex items-center justify-between gap-3 py-2">
                <span className="text-ink-500">Starts</span>
                <input
                  type="date"
                  disabled={locked}
                  className={cn(inputClass, "w-40")}
                  value={s.start}
                  onChange={(e) => patch({ start: e.target.value })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-2">
                <span className="text-ink-500">Until</span>
                <input
                  type="date"
                  disabled={locked}
                  className={cn(inputClass, "w-40")}
                  value={s.end}
                  onChange={(e) => patch({ end: e.target.value })}
                />
              </label>
            </dl>
            <div className="mt-2 flex flex-col gap-2">
              {(
                [
                  ["app", "In the Medisense app", "The family ticks each day"],
                  ["pdf", "PDF by email", "Printable, with pictures"],
                  ["translated", "Translated copy", "Only if the family asks for one"],
                ] as const
              ).map(([k, t, sub]) => (
                <label key={k} className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    disabled={locked}
                    className="mt-1 size-4 accent-accent-fill"
                    checked={s[k]}
                    onChange={(e) => patch({ [k]: e.target.checked })}
                  />
                  <span>
                    <span className="block text-small text-ink-900">{t}</span>
                    <span className="block text-caption text-ink-500">{sub}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-caption text-ink-500">
              Sent with the session’s note. You can’t change it after sending · make a new week
              instead.
            </p>
          </Panel>

          {preview && (
            <Panel
              title={`What ${first}’s family sees`}
              icon={<Eye className="size-4" aria-hidden="true" />}
            >
              <ol className="list-decimal pl-5 text-small text-ink-900">
                {added.map((a) => (
                  <li key={a.id} className="mb-1">
                    <strong>{a.title}</strong> · {a.often} · {a.long}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-caption text-ink-500">
                The family sees the steps and safety tips, never clinical notes.
              </p>
            </Panel>
          )}

          <Panel
            title="Suggested from the plan"
            icon={<Target className="size-4" aria-hidden="true" />}
          >
            {goals.length > 0 ? (
              <ul className="text-small text-ink-900">
                {goals.slice(0, 3).map((g) => (
                  <li key={g.id} className="mb-1.5">
                    <strong>{g.title}</strong>
                    <span className="block text-caption text-ink-500">
                      {g.current ? `Now ${g.current}` : "No result yet"}
                      {g.target ? ` · target ${g.target}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-ink-500">
                No active plan goals yet. Pick activities by hand.
              </p>
            )}
            <p className="mt-2 text-caption text-ink-500">You decide · nothing is added for you</p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
