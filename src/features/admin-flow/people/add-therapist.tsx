"use client";

import { Check, Copy, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { firstName } from "@/lib/admin-flow/derive";
import { checkName, requiredChecks, WEEKDAY_SHORT } from "@/lib/admin-flow/people";
import { addBusinessDays, dayFromIso, isoOfDay, mondayOf } from "@/lib/admin-flow/time";
import {
  CLINICAL_LEAD,
  DISCIPLINES,
  PLACES,
  PRACTITIONER,
  PROGRAMS,
  SERVICE_NAME,
  type CheckKind,
  type Discipline,
  type FlowState,
  type Place,
  type Program,
  type Therapist,
} from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { FlowHeader, FlowScreen } from "../ui";
import { CheckIcon, Pick, Tag } from "./bits";
import { Crumbs } from "./staff-record";

type Level = Therapist["level"];
type Form = {
  name: string;
  email: string;
  phone: string;
  discipline: Discipline;
  level: Level;
  employment: string;
  start: string;
  supervisor: string;
  area: "North" | "South";
  base: string;
  limit: string;
  days: number[];
  places: Place[];
  programs: Program[];
  services: string[];
};
const EMPLOYMENT = [
  "Employee · full time",
  "Employee · part time",
  "Employee · casual",
  "Contractor",
];
const LIMIT: Record<Level, string> = { Graduate: "18", Clinician: "24", Senior: "26" };

/** Extra services a therapist can be approved for, beyond the therapy itself. */
const EXTRA: Partial<Record<Discipline, string[]>> = {
  OT: [
    "Functional Capacity Assessment",
    "Assistive Technology Assessment",
    "Home Modification Assessment",
  ],
  Speech: ["Speech/Language Assessment", "Swallowing Assessment"],
  Psychology: ["Psychological Assessment"],
};

const ORDER: CheckKind[] = ["ahpra", "insurance", "first-aid", "blue-card", "ndis", "car"];

const blank = (): Form => ({
  name: "",
  email: "",
  phone: "",
  discipline: "OT",
  level: "Clinician",
  employment: EMPLOYMENT[0] ?? "",
  start: isoOfDay(mondayOf(addBusinessDays(0, 20))),
  supervisor: "",
  area: "North",
  base: "",
  limit: LIMIT.Clinician,
  days: [1, 2, 3, 4, 5],
  places: ["Home", "Telehealth"],
  programs: ["NDIS", "Private"],
  services: [],
});

const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export function AddTherapist() {
  return <FlowScreen>{(state) => <Add state={state} />}</FlowScreen>;
}

function Add({ state }: { state: FlowState }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(() => ({
    ...blank(),
    ...(state.newTherapist as Partial<Form> | undefined),
  }));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"draft" | "invite" | null>(null);
  const [done, setDone] = useState<{
    id: string;
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const set = (next: Partial<Form>) => setF((x) => ({ ...x, ...next }));
  const toggle = <T,>(items: T[], x: T) =>
    items.includes(x) ? items.filter((y) => y !== x) : [...items, x];

  const who = f.name.trim() ? firstName(f.name.trim()) : "They";
  const uploads = f.name.trim() ? `${who} uploads` : "They upload";
  const children = f.programs.includes("Early Childhood") || f.places.includes("School");
  const needed = requiredChecks({
    children,
    programs: f.programs,
    settings: PLACES.map((place) => ({ place, ok: f.places.includes(place) })),
  });
  // Checks for every visit first, then the ones their programs and settings add.
  const checks = ORDER.filter((k) => needed.includes(k));
  const seniors = state.therapists.filter(
    (t) => t.discipline === f.discipline && t.status === "active" && t.level !== "Graduate",
  );
  const lead = firstName(CLINICAL_LEAD);
  const why = (k: CheckKind) => {
    const on = (names: string[]) =>
      `Because ${list(names)} ${names.length > 1 ? "are" : "is"} ticked`;
    if (k === "blue-card")
      return on([
        ...(f.programs.includes("Early Childhood") ? ["Early Childhood"] : []),
        ...(f.places.includes("School") ? ["School"] : []),
      ]);
    if (k === "ndis") return on(["NDIS"]);
    if (k === "car") return on(f.places.filter((p) => p === "Home" || p === "Community"));
    return k === "ahpra" ? `${SERVICE_NAME[f.discipline]} · all visits` : "All visits";
  };

  const limit = Number(f.limit);
  const errors = {
    name: /^\S+ \S+/.test(f.name.trim()) ? undefined : "Add their first and last name",
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? undefined : "Add a work email",
    start: f.start ? undefined : "Choose a start date",
    base: f.base.trim() ? undefined : "Add the suburb they start from",
    limit:
      Number.isInteger(limit) && limit >= 1 && limit <= 60 ? undefined : "A number from 1 to 60",
    supervisor:
      f.level === "Graduate" && !f.supervisor ? "A graduate needs a supervisor" : undefined,
    days: f.days.length ? undefined : "Choose at least one day",
    places: f.places.length ? undefined : "Choose at least one",
    programs: f.programs.length ? undefined : "Choose at least one",
  };
  const problems = Object.values(errors).filter(Boolean);
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  const invite = async () => {
    setTried(true);
    if (problems.length) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setBusy("invite");
    const answer = await act(
      {
        type: "therapist.invite",
        name: f.name,
        email: f.email,
        phone: f.phone,
        discipline: f.discipline,
        area: f.area,
        base: f.base,
        level: f.level,
        employment: f.employment,
        startD: dayFromIso(f.start),
        supervisor: f.level === "Graduate" ? f.supervisor : CLINICAL_LEAD,
        limit,
        week: f.days.map((wd) => ({ wd, start: 9 * 60, end: 17 * 60 })),
        programs: f.programs,
        places: f.places,
        services: f.services,
      },
      { quiet: true },
    );
    setBusy(null);
    if (!answer) return;
    const added = answer.state.therapists.find((t) => t.email === f.email.trim().toLowerCase());
    setDone({
      id: added?.id ?? "",
      name: added?.name ?? f.name,
      email: answer.invite?.email ?? f.email,
      password: answer.invite?.temporaryPassword ?? "",
    });
  };

  return (
    <div className="space-y-5">
      <Crumbs
        items={[{ label: "Therapists", href: "/care/therapists" }, { label: "Add a therapist" }]}
      />
      <FlowHeader
        title="Add a therapist"
        sub="Creates their staff record and sends an invite. They can't be booked until their checks are verified."
        actions={
          <>
            <Button
              loading={busy === "draft"}
              onClick={async () => {
                setBusy("draft");
                await act({ type: "therapist.draft", form: f });
                setBusy(null);
              }}
            >
              Save draft
            </Button>
            <Button variant="primary" loading={busy === "invite"} onClick={() => void invite()}>
              <Send className="size-4" aria-hidden="true" />
              Send invite
            </Button>
          </>
        }
      />
      {tried && problems.length > 0 && (
        <p
          role="alert"
          className="rounded-card border border-over-dot/40 bg-over-bg px-4 py-3 text-body font-medium text-over"
        >
          {problems.length} {problems.length === 1 ? "thing needs" : "things need"} fixing before
          the invite can go: {problems.join(" · ")}
        </p>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Section n={1} title="Who they are">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Full name" error={err("name")}>
                <input
                  value={f.name}
                  aria-invalid={!!err("name")}
                  autoComplete="off"
                  onChange={(e) => set({ name: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Work email · their sign-in" error={err("email")}>
                <input
                  type="email"
                  value={f.email}
                  aria-invalid={!!err("email")}
                  autoComplete="off"
                  placeholder="name@medisense.com.au"
                  onChange={(e) => set({ email: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Mobile">
                <input
                  type="tel"
                  value={f.phone}
                  autoComplete="off"
                  onChange={(e) => set({ phone: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Therapy">
                <Select
                  value={f.discipline}
                  aria-label="Therapy"
                  className="h-10"
                  onChange={(e) =>
                    set({
                      discipline: DISCIPLINES.find((d) => d === e.target.value) ?? f.discipline,
                      services: [],
                      supervisor: "",
                    })
                  }
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {PRACTITIONER[d]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Seniority">
                <Select
                  value={f.level}
                  aria-label="Seniority"
                  className="h-10"
                  onChange={(e) => {
                    const level = (["Graduate", "Clinician", "Senior"] as const).find(
                      (x) => x === e.target.value,
                    );
                    if (level) set({ level, limit: LIMIT[level] });
                  }}
                >
                  <option>Graduate</option>
                  <option>Clinician</option>
                  <option>Senior</option>
                </Select>
              </Field>
              <Field label="Employment">
                <Select
                  value={f.employment}
                  aria-label="Employment"
                  className="h-10"
                  onChange={(e) => set({ employment: e.target.value })}
                >
                  {EMPLOYMENT.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Start date" error={err("start")}>
                <DateInput
                  value={f.start}
                  min={isoOfDay(0)}
                  aria-label="Start date"
                  onChange={(e) => set({ start: e.target.value })}
                />
              </Field>
              <Field label="Clinical lead">
                <input readOnly value={CLINICAL_LEAD} className={cn(inputClass, "bg-sunken")} />
              </Field>
              <Field
                label="Supervisor (graduates)"
                error={err("supervisor")}
                hint={f.level === "Graduate" ? "Their notes are co-signed" : undefined}
              >
                <Select
                  value={f.supervisor}
                  aria-label="Supervisor"
                  className="h-10"
                  disabled={f.level !== "Graduate"}
                  onChange={(e) => set({ supervisor: e.target.value })}
                >
                  <option value="">
                    {f.level === "Graduate" ? "Choose a supervisor" : "Not needed"}
                  </option>
                  {seniors.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Section>
          <Section
            n={2}
            title="How they work"
            aside="They can ask to change these later; HR approves"
          >
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Region">
                <Select
                  value={f.area}
                  aria-label="Region"
                  className="h-10"
                  onChange={(e) => set({ area: e.target.value === "South" ? "South" : "North" })}
                >
                  <option value="North">Brisbane North</option>
                  <option value="South">Brisbane South</option>
                </Select>
              </Field>
              <Field label="Starts from (suburb)" error={err("base")}>
                <input
                  value={f.base}
                  aria-invalid={!!err("base")}
                  onChange={(e) => set({ base: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Caseload limit"
                error={err("limit")}
                hint={`Patients · usual for a ${f.level.toLowerCase()} is ${LIMIT[f.level]}`}
              >
                <input
                  inputMode="numeric"
                  value={f.limit}
                  aria-invalid={!!err("limit")}
                  onChange={(e) => set({ limit: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <Group
                label="Working days · 9 am – 5 pm"
                error={err("days")}
                hint={`${f.days.length * 8} h a week`}
              >
                {[1, 2, 3, 4, 5].map((wd) => {
                  const on = f.days.includes(wd);
                  return (
                    <button
                      key={wd}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ days: toggle(f.days, wd).sort() })}
                      className={cn(
                        "h-11 w-14 cursor-pointer rounded-control border text-small font-semibold",
                        on
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : "border-border-strong bg-surface text-ink-700 hover:bg-sunken",
                      )}
                    >
                      {WEEKDAY_SHORT[wd]}
                    </button>
                  );
                })}
              </Group>
              <Group label="Where they see patients" error={err("places")}>
                {PLACES.map((p) => (
                  <Pick
                    key={p}
                    multi
                    on={f.places.includes(p)}
                    onClick={() => set({ places: toggle(f.places, p) })}
                  >
                    {p}
                  </Pick>
                ))}
              </Group>
              <Group label="Programs" error={err("programs")}>
                {PROGRAMS.map((p) => (
                  <Pick
                    key={p}
                    multi
                    on={f.programs.includes(p)}
                    onClick={() => set({ programs: toggle(f.programs, p) })}
                  >
                    {p}
                  </Pick>
                ))}
              </Group>
              <Group label="Services · the clinical lead approves">
                <Pick multi on onClick={() => toast("Their main therapy is always asked for")}>
                  {SERVICE_NAME[f.discipline]}
                </Pick>
                {(EXTRA[f.discipline] ?? []).map((x) => (
                  <Pick
                    key={x}
                    multi
                    on={f.services.includes(x)}
                    onClick={() => set({ services: toggle(f.services, x) })}
                  >
                    {x}
                  </Pick>
                ))}
              </Group>
            </div>
          </Section>
          <Section
            n={3}
            title="Registration and checks they must send"
            aside="Worked out from their therapy, programs and settings"
          >
            <ul className="divide-y divide-border rounded-card border border-border">
              {checks.map((k) => (
                <li
                  key={k}
                  className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 px-4 py-3 text-body md:grid-cols-[2.25rem_1.2fr_1fr_auto]"
                >
                  <CheckIcon kind={k} />
                  <span>
                    <b className="block font-semibold text-ink-900">{checkName(k, f.discipline)}</b>
                    <span className="text-small text-ink-500">{why(k)}</span>
                  </span>
                  <span className="text-small text-ink-700 max-md:hidden">
                    {uploads}
                    {k === "ahpra" && ` · ${lead} checks the public register`}
                  </span>
                  <Tag tone="neutral">Will be asked</Tag>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-small text-ink-500">
              Admin doesn&apos;t type numbers or dates here.{" "}
              {f.name.trim() ? `${who} adds` : "They add"} them with a copy of each document, and
              the clinical lead verifies them.
            </p>
          </Section>
        </div>
        <aside className="space-y-5">
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-section font-semibold text-ink-900">What happens next</h2>
            <ol className="mt-2 divide-y divide-border">
              {(
                [
                  [
                    "Invited",
                    "Their sign-in is created. You give them a temporary password, which they change.",
                    "available",
                  ],
                  [
                    "Sends documents",
                    `${checks.length} checks, in Registration and checks on their profile.`,
                    "available",
                  ],
                  [
                    "Pending verification",
                    `${lead} checks each one. They can't be booked or offered patients yet.`,
                    "watch",
                  ],
                  [
                    "Active",
                    "Matching can offer referrals that fit their services, programs and region.",
                    "healthy",
                  ],
                ] as const
              ).map(([title, text, tone], i) => (
                <li key={title} className="flex gap-3 py-3">
                  <Tag tone={tone} className="size-7 flex-none justify-center self-start px-0">
                    {i + 1}
                  </Tag>
                  <span className="text-small text-ink-700">
                    <b className="block text-body font-semibold text-ink-900">{title}</b>
                    {text}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-section font-semibold text-ink-900">Before their first visit</h2>
            <ul className="mt-2 space-y-2 text-body text-ink-700">
              {[
                `All ${checks.length} checks verified`,
                "Portal tour and note-writing training",
                `Shadow 2 visits with ${firstName(f.level === "Graduate" && f.supervisor ? f.supervisor : CLINICAL_LEAD)}`,
                "Laptop and phone set up",
              ].map((x) => (
                <li key={x} className="flex items-center gap-2.5">
                  <i
                    className="size-4 flex-none rounded-[4px] border border-border-strong"
                    aria-hidden="true"
                  />
                  {x}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-small text-ink-500">Shown on their staff record until done.</p>
          </section>
        </aside>
      </div>
      {done && (
        <Dialog
          title={`${done.name} is invited`}
          description="Give them these details yourself. The password is shown once and they change it when they first sign in."
          size="sm"
          onRequestClose={() => router.push(`/care/therapists/${done.id}`)}
          footer={
            <Button variant="primary" onClick={() => router.push(`/care/therapists/${done.id}`)}>
              <Check className="size-4" aria-hidden="true" />
              Open staff record
            </Button>
          }
        >
          <dl className="divide-y divide-border rounded-card border border-border bg-surface">
            {[
              ["Sign-in email", done.email],
              ["Temporary password", done.password],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center gap-3 px-4 py-3">
                <dt className="w-40 text-small text-ink-500">{k}</dt>
                <dd className="min-w-0 flex-1 font-mono text-body break-all text-ink-900">{v}</dd>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Copy ${k?.toLowerCase()}`}
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(v ?? "")
                      .then(() => toast("Copied"))
                      .catch(() => toast("Couldn't copy", { tone: "error" }))
                  }
                >
                  <Copy className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
    </div>
  );
}

function Section({
  n,
  title,
  aside,
  children,
}: {
  n: number;
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-7 items-center justify-center rounded-full bg-avatar text-small font-bold text-on-avatar"
        >
          {n}
        </span>
        <h2 className="flex-1 text-section font-semibold text-ink-900">{title}</h2>
        {aside && <span className="text-small text-ink-500">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Group({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-caption font-semibold text-ink-700">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
      {error ? (
        <p className="mt-1.5 text-caption font-medium text-over">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-small text-ink-500">{hint}</p>
      )}
    </div>
  );
}
