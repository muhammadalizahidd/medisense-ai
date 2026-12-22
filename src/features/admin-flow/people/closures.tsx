"use client";

import { CalendarDays, CalendarPlus, Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateInput } from "@/components/ui/date-picker";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { firstName, therapistOf } from "@/lib/admin-flow/derive";
import {
  closureApplies,
  scopeLabel,
  spanLabel,
  visitsInClosure,
  WEEKDAY_LONG,
} from "@/lib/admin-flow/people";
import {
  clock,
  dayFromIso,
  dayLong,
  dayMonth,
  dayShort,
  dayYear,
  holidayName,
  holidaysBetween,
  isoOfDay,
  isWeekend,
  yearOf,
} from "@/lib/admin-flow/time";
import {
  AREAS,
  DISCIPLINES,
  type Closure,
  type DayHours,
  type Discipline,
  type FlowState,
} from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { FlowHeader, td, th } from "../ui";
import { Tag } from "./bits";

type Length = "day" | "time" | "days";
type Scope = Closure["scope"];

/** One value for the "who it applies to" list. */
const scopes = (): { id: string; label: string; scope: Scope }[] => [
  { id: "everyone", label: "Everyone", scope: { kind: "everyone" } },
  ...AREAS.map((area) => ({
    id: area,
    label: `Brisbane ${area}`,
    scope: { kind: "region" as const, area },
  })),
  ...DISCIPLINES.map((discipline) => ({
    id: discipline,
    label: `${discipline} team`,
    scope: { kind: "team" as const, discipline },
  })),
  ...DISCIPLINES.flatMap((discipline) =>
    AREAS.map((area) => ({
      id: `${discipline}|${area}`,
      label: `${discipline} · Brisbane ${area}`,
      scope: { kind: "team" as const, discipline, area },
    })),
  ),
];

const CHIPS: Discipline[] = ["OT", "Speech", "Physio"];

/** Opening hours, public holidays and the days Medisense is closed. */
export function Closures({
  state,
  onView,
}: {
  state: FlowState;
  onView: (view: "day" | "week" | "month" | "closures") => void;
}) {
  const [removing, setRemoving] = useState<Closure | null>(null);
  const [busy, setBusy] = useState(false);
  const list = [...state.closures].filter((c) => c.toD >= 0).sort((a, b) => a.fromD - b.fromD);
  return (
    <div className="space-y-5">
      <FlowHeader
        title="Opening hours and closures"
        sub="When Medisense sees patients. Calendar, booking, leave and the therapist portal all follow these days."
        actions={
          <Button onClick={() => onView("day")}>
            <CalendarDays className="size-4" aria-hidden="true" />
            Back to calendar
          </Button>
        }
      />
      <Tabs
        label="Calendar"
        tabs={[
          { id: "day", label: "Day" },
          { id: "week", label: "Week" },
          { id: "month", label: "Month" },
          { id: "closures", label: "Opening hours and closures" },
        ]}
        value="closures"
        onChange={onView}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <AddClosure state={state} />
          <section className="rounded-card border border-border bg-surface">
            <div className="px-5 pt-5 pb-3">
              <h2 className="text-section font-semibold text-ink-900">Practice closures</h2>
              <p className="text-body text-ink-500">
                Added by admin. Each one blocks bookings and moves visits already booked.
              </p>
            </div>
            {list.length === 0 ? (
              <p className="border-t border-border px-5 py-8 text-center text-body text-ink-500">
                No closures are planned.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-160 text-body">
                  <thead>
                    <tr>
                      <th className={th}>Date</th>
                      <th className={th}>Closure</th>
                      <th className={th}>Applies to</th>
                      <th className={th}>Visits</th>
                      <th className={th}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id} className="border-t border-border">
                        <td className={cn(td, "font-semibold whitespace-nowrap text-ink-900")}>
                          {spanLabel(c.fromD, c.toD, yearOf(c.toD) !== yearOf(0))}
                          {c.fromMin !== undefined &&
                            ` · from ${clock(c.fromMin).replace(":00", "")}`}
                        </td>
                        <td className={cn(td, "font-semibold text-ink-900")}>{c.name}</td>
                        <td className={cn(td, "text-ink-900")}>{scopeLabel(state, c)}</td>
                        <td className={td}>
                          <Tag tone={c.moved ? "healthy" : "neutral"}>
                            {c.moved ? `${c.moved} moved` : "None booked"}
                          </Tag>
                          <span className="mt-1 block text-small text-ink-500">
                            {c.moved && c.toldD !== undefined
                              ? `Families told ${dayShort(c.toldD)}`
                              : c.scope.kind === "everyone"
                                ? ""
                                : state.therapists
                                    .filter((t) => closureApplies(c, t))
                                    .slice(0, 4)
                                    .map((t) => firstName(t.name))
                                    .join(", ")}
                          </span>
                        </td>
                        <td className={cn(td, "text-right")}>
                          <Button variant="danger" size="sm" onClick={() => setRemoving(c)}>
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <aside className="space-y-5">
          <OpeningHours week={state.openHours} />
          <section className="rounded-card border border-border bg-surface p-5 text-body">
            <h2 className="text-section font-semibold text-ink-900">Queensland public holidays</h2>
            <p className="mt-0.5 text-small text-ink-500">
              Blocked for everyone automatically. Updated each year from the Queensland Government
              list.
            </p>
            <dl className="mt-2 divide-y divide-border">
              {holidaysBetween(0, 400)
                .filter((h) => !isWeekend(h.d))
                .slice(0, 8)
                .map((h) => (
                  <div key={h.d} className="flex justify-between gap-3 py-2.5">
                    <dt className="text-ink-700">{h.name}</dt>
                    <dd className="flex-none font-semibold text-ink-900">
                      {yearOf(h.d) === yearOf(0) ? dayShort(h.d) : dayYear(h.d)}
                    </dd>
                  </div>
                ))}
            </dl>
            <p className="border-t border-border pt-3 text-small text-ink-500">
              Leave never counts a public holiday as a working day.
            </p>
          </section>
        </aside>
      </div>
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`}
          confirmLabel="Remove closure"
          busy={busy}
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            setBusy(true);
            const ok = await act({ type: "closure.remove", id: removing.id });
            setBusy(false);
            if (ok) setRemoving(null);
          }}
        >
          Those times can be booked again. Visits already sent to Change requests stay there.
        </ConfirmDialog>
      )}
    </div>
  );
}

function AddClosure({ state }: { state: FlowState }) {
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [who, setWho] = useState("everyone");
  const [length, setLength] = useState<Length>("day");
  const [time, setTime] = useState(13 * 60);
  const [typed, setTyped] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const options = scopes();
  const scope = options.find((x) => x.id === who)?.scope ?? { kind: "everyone" as const };
  const fromD = from ? dayFromIso(from) : null;
  const toD = length === "days" && to ? dayFromIso(to) : fromD;
  const fromMin = length === "time" ? time : undefined;
  const hit =
    fromD === null || toD === null ? [] : visitsInClosure(state, { fromD, toD, fromMin, scope });
  const people = scope.kind === "everyone" ? "Medisense" : scopeLabel(state, { scope });
  const suggested =
    fromD === null
      ? ""
      : `${people} is closed${name.trim() ? ` for ${name.trim().toLowerCase()}` : ""} on ${dayLong(fromD).replace(/ \d{4}$/, "")}${
          length === "time" ? ` from ${clock(time)}` : ""
        }${length === "days" && toD !== null && toD > fromD ? ` to ${dayLong(toD).replace(/ \d{4}$/, "")}` : ""}. We'll contact you about a new time.`;
  const message = typed ?? suggested;
  const already =
    fromD !== null && length !== "days"
      ? (holidayName(fromD) ?? (isWeekend(fromD) ? "A weekend" : null))
      : null;
  const teams = new Map<string, number>();
  for (const v of hit) {
    const d = therapistOf(state, v.therapistId)?.discipline;
    const key = d && CHIPS.includes(d) ? d : "Other";
    teams.set(key, (teams.get(key) ?? 0) + 1);
  }
  const clear = () => {
    setName("");
    setFrom("");
    setTo("");
    setWho("everyone");
    setLength("day");
    setTyped(null);
    setTried(false);
  };
  const errors = {
    name: name.trim() ? undefined : "Give it a name",
    from: fromD === null ? "Choose a date" : undefined,
    to:
      length === "days" && (!to || (toD ?? 0) < (fromD ?? 0))
        ? "Choose a last day after the first"
        : undefined,
  };
  const save = async () => {
    setTried(true);
    if (errors.name || errors.from || errors.to || already) return;
    setBusy(true);
    const ok = await act({ type: "closure.save", name, fromD, toD, fromMin, scope, message });
    setBusy(false);
    if (ok) clear();
  };
  return (
    <section className="rounded-card border border-accent bg-surface p-5">
      <h2 className="flex items-center gap-2.5 text-section font-semibold text-ink-900">
        <CalendarPlus className="size-5 text-accent" aria-hidden="true" />
        Add a closure
      </h2>
      <p className="text-body text-ink-500">
        For days the whole practice, a region or a therapy team won&apos;t see patients.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
        <Field label="Name" error={tried ? errors.name : undefined}>
          <input
            value={name}
            placeholder="Team training day"
            aria-invalid={tried && !!errors.name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field
          label={length === "days" ? "First day" : "Date"}
          error={already ? `${already}: already closed` : tried ? errors.from : undefined}
        >
          <DateInput
            value={from}
            min={isoOfDay(0)}
            aria-label={length === "days" ? "First day" : "Date"}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="Who it applies to">
          <Select
            value={who}
            className="h-10"
            aria-label="Who it applies to"
            onChange={(e) => setWho(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-1 text-caption font-semibold text-ink-700">How long</p>
          <Segmented<Length>
            label="How long"
            options={[
              { id: "day", label: "Whole day" },
              { id: "time", label: "From a time" },
              { id: "days", label: "Several days" },
            ]}
            value={length}
            onChange={setLength}
          />
          {length === "time" && (
            <div className="mt-3 max-w-48">
              <Field label="Closed from">
                <Select
                  value={time}
                  className="h-10"
                  aria-label="Closed from"
                  onChange={(e) => setTime(Number(e.target.value))}
                >
                  {Array.from({ length: 14 }, (_, i) => 10 * 60 + i * 30).map((m) => (
                    <option key={m} value={m}>
                      {clock(m)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {length === "days" && (
            <div className="mt-3 max-w-60">
              <Field label="Last day" error={tried ? errors.to : undefined}>
                <DateInput
                  value={to}
                  min={from || isoOfDay(0)}
                  aria-label="Last day"
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
            </div>
          )}
        </div>
        <Field label="Message to families (optional)">
          <textarea
            value={message}
            rows={3}
            placeholder="Choose a date and a message is written for you to change"
            onChange={(e) => setTyped(e.target.value)}
            className={cn(inputClass, "h-auto py-2")}
          />
        </Field>
      </div>
      {fromD !== null && !already && (
        <div
          role="status"
          className={cn(
            "mt-4 flex gap-3 rounded-card border px-4 py-3.5",
            hit.length
              ? "border-watch-dot/50 bg-watch-bg/50"
              : "border-healthy-dot/40 bg-healthy-bg/50",
          )}
        >
          {hit.length ? (
            <TriangleAlert className="mt-0.5 size-5 flex-none text-watch" aria-hidden="true" />
          ) : (
            <Check className="mt-0.5 size-5 flex-none text-healthy" aria-hidden="true" />
          )}
          <div className="text-body text-ink-700">
            <p className="font-semibold text-ink-900">
              {hit.length
                ? `${hit.length} booked ${hit.length === 1 ? "visit falls" : "visits fall"} ${length === "days" ? "in these days" : "on this day"}`
                : `No booked visits fall ${length === "days" ? "in these days" : "on this day"}`}
            </p>
            <p>
              {hit.length ? (
                <>
                  When you save: new bookings stop on {dayMonth(fromD)}, the {hit.length}{" "}
                  {hit.length === 1 ? "visit goes" : "visits go"} to <b>Change requests</b> to move,
                  and each family gets the message above. Therapists see the day blocked on their
                  schedule.
                </>
              ) : (
                "New bookings stop then, and therapists see it blocked on their schedule."
              )}
            </p>
            {teams.size > 0 && (
              <p className="mt-2 flex flex-wrap gap-2">
                {[...CHIPS, "Other"].flatMap((k) => {
                  const n = teams.get(k);
                  return n ? [<Tag key={k} tone="neutral">{`${k} ${n}`}</Tag>] : [];
                })}
              </p>
            )}
          </div>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={clear}>Cancel</Button>
        <Button variant="primary" loading={busy} onClick={() => void save()}>
          <Check className="size-4" aria-hidden="true" />
          Save closure
        </Button>
      </div>
    </section>
  );
}

function OpeningHours({ week }: { week: DayHours[] }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(week);
  const [busy, setBusy] = useState(false);
  const same =
    week.length === 5 && week.every((h) => h.start === week[0]?.start && h.end === week[0]?.end);
  const range = (h: DayHours) => `${clock(h.start)} – ${clock(h.end)}`;
  const rows: [string, string][] =
    same && week[0]
      ? [["Monday – Friday", range(week[0])]]
      : [1, 2, 3, 4, 5].map((wd) => {
          const h = week.find((x) => x.wd === wd);
          return [WEEKDAY_LONG[wd] ?? "", h ? range(h) : "Closed"];
        });
  const times = Array.from({ length: 25 }, (_, i) => 7 * 60 + i * 30);
  return (
    <section className="rounded-card border border-border bg-surface p-5 text-body">
      <div className="flex items-center justify-between">
        <h2 className="text-section font-semibold text-ink-900">Opening hours</h2>
        {!editing && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(week);
              setEditing(true);
            }}
          >
            Edit
          </Button>
        )}
      </div>
      {editing ? (
        <div className="mt-3 space-y-2">
          {[1, 2, 3, 4, 5].map((wd) => {
            const h = draft.find((x) => x.wd === wd);
            const set = (next: Partial<DayHours>) =>
              setDraft((list) => list.map((x) => (x.wd === wd ? { ...x, ...next } : x)));
            const day = WEEKDAY_LONG[wd] ?? "";
            return (
              <div key={wd} className="grid grid-cols-[6.5rem_1fr_1fr] items-center gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-small font-semibold text-ink-900">
                  <input
                    type="checkbox"
                    checked={!!h}
                    onChange={() =>
                      setDraft((list) =>
                        h
                          ? list.filter((x) => x.wd !== wd)
                          : [...list, { wd, start: 9 * 60, end: 17 * 60 }].sort(
                              (a, b) => a.wd - b.wd,
                            ),
                      )
                    }
                    className="size-4 accent-(--color-accent-fill)"
                  />
                  {day.slice(0, 3)}
                </label>
                {h ? (
                  <>
                    <Select
                      value={h.start}
                      aria-label={`${day} opens`}
                      onChange={(e) => set({ start: Number(e.target.value) })}
                    >
                      {times.map((m) => (
                        <option key={m} value={m}>
                          {clock(m)}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={h.end}
                      aria-label={`${day} closes`}
                      onChange={(e) => set({ end: Number(e.target.value) })}
                    >
                      {times.map((m) => (
                        <option key={m} value={m}>
                          {clock(m)}
                        </option>
                      ))}
                    </Select>
                  </>
                ) : (
                  <span className="col-span-2 text-small text-ink-500">Closed</span>
                )}
              </div>
            );
          })}
          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await act({ type: "openHours.save", week: draft });
                setBusy(false);
                if (ok) setEditing(false);
              }}
            >
              Save hours
            </Button>
          </div>
        </div>
      ) : (
        <dl className="mt-2 divide-y divide-border">
          {[...rows, ["Saturday and Sunday", "Closed"], ["Telehealth", "Same hours"]].map(
            ([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2.5">
                <dt className="text-ink-700">{k}</dt>
                <dd className="font-semibold text-ink-900">{v}</dd>
              </div>
            ),
          )}
        </dl>
      )}
      <p className="mt-2 border-t border-border pt-3 text-small text-ink-500">
        Visits can&apos;t be booked outside these hours.
      </p>
    </section>
  );
}
