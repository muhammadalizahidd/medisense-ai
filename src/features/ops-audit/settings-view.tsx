"use client";

import {
  AlarmClock,
  BellRing,
  Check,
  ClipboardCheck,
  LayoutGrid,
  Lock,
  Minus,
  Plus,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError } from "@/lib/live/client";
import {
  AREAS,
  RUN_TIMES,
  severityLabel,
  timeLabel,
  type DailySettings,
  type Severity,
} from "@/lib/ops-audit/daily";
import { builtInRoles } from "@/lib/permissions/catalogue";
import { SUPER_ADMIN_ROLE } from "@/lib/permissions/can";
import { AuditRulesDialog } from "@/features/ask/audit-rules-dialog";
import { AreaTile, Card, PriorityBadge, fmtWhen } from "./bits";
import type { DailyData } from "./daily-audit";

const ROLES = [SUPER_ADMIN_ROLE, ...builtInRoles.map((r) => r.name)];

/** Who hears about the report, what is in it, and how long people have to act. */
export function SettingsView({ data, onSaved }: { data: DailyData; onSaved: () => void }) {
  const [s, setS] = useState<DailySettings>(data.settings);
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  const can = data.canManage;
  // Only what a person can change counts; the version and "saved by" change on every save.
  const editable = (x: DailySettings) =>
    JSON.stringify([x.runTime, [...x.recipients].sort(), x.areas, x.dueDays]);
  const dirty = editable(s) !== editable(data.settings);

  async function save() {
    setBusy(true);
    try {
      await api("/api/care/daily-audit", { body: { action: "settings", settings: s } });
      toast("Settings saved", { detail: "They apply from the next report." });
      onSaved();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The settings didn't save.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const toggleRole = (r: string) =>
    setS((x) => ({
      ...x,
      recipients: x.recipients.includes(r)
        ? x.recipients.filter((y) => y !== r)
        : [...x.recipients, r],
    }));

  return (
    <>
      {!can && (
        <p className="flex items-center gap-2 rounded-card border border-border bg-sunken px-4 py-3 text-small text-ink-700">
          <Lock className="size-4 text-ink-500" aria-hidden="true" />
          You can read these settings. A Super Admin or operations manager can change them.
        </p>
      )}
      <div className="grid items-stretch gap-5 xl:grid-cols-2">
        <Card
          title="When it runs"
          hint="One report a day, for the day before. You choose the time."
          icon={AlarmClock}
          tone="bg-kind-orange/12 text-kind-orange"
        >
          <div className="flex flex-wrap items-center gap-4 rounded-control bg-sunken p-4">
            <span className="flex-none type-display text-h1 leading-none whitespace-nowrap text-ink-900">
              {timeLabel(s.runTime)}
            </span>
            <span className="min-w-0 flex-1 text-small text-ink-700">
              Every day at this time, Brisbane time. It reviews the whole of the day before,
              midnight to midnight, and lists open work as at the moment it runs.
            </span>
          </div>
          <label className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-border px-4 py-3">
            <span>
              <span className="block text-small font-semibold text-ink-900">Change the time</span>
              <span className="block text-caption text-ink-500">
                Pick any hour. The next report runs at the new time.
              </span>
            </span>
            <Select
              aria-label="Time the report runs"
              value={s.runTime}
              disabled={!can}
              onChange={(e) => setS((x) => ({ ...x, runTime: e.target.value }))}
              className="w-40"
            >
              {RUN_TIMES.map((t) => (
                <option key={t} value={t}>
                  {timeLabel(t)}
                </option>
              ))}
            </Select>
          </label>
          <ul className="mt-4 flex flex-col gap-2 text-small text-ink-700">
            {[
              "Running it again the same day makes a new revision; the first one is kept.",
              "Only the first report of the day sends the morning message.",
              "If a rule can't run, its earlier items stay open instead of counting as fixed.",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <Check className="mt-0.5 size-4 flex-none text-healthy" aria-hidden="true" /> {t}
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Who gets the morning message"
          hint="A short count and a link. Patient details stay inside Medisense."
          icon={BellRing}
          tone="bg-kind-teal/12 text-kind-teal"
        >
          <div className="flex flex-wrap gap-2">
            {ROLES.map((r) => {
              const on = s.recipients.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  disabled={!can}
                  aria-pressed={on}
                  onClick={() => toggleRole(r)}
                  className={cn(
                    "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small font-semibold transition-[background-color,border-color,transform] duration-(--duration-fast) active:scale-[0.98] disabled:cursor-not-allowed",
                    on
                      ? "border-accent-fill bg-accent-fill text-on-accent"
                      : "border-border-strong bg-surface text-ink-700 hover:border-accent-fill hover:text-accent",
                  )}
                >
                  {on ? (
                    <Check className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Plus className="size-3.5" aria-hidden="true" />
                  )}
                  {r}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-caption text-ink-500">
            {s.recipients.length
              ? `Staff with any of these roles get it: ${s.recipients.join(", ")}.`
              : "Nobody gets a message. The report is still made and kept."}
          </p>
        </Card>
      </div>

      <Card
        title="Areas in the report"
        hint="Turn an area off and it still shows, marked Turned off, so nothing disappears quietly."
        icon={LayoutGrid}
        flush
      >
        <ul className="grid divide-y divide-border md:grid-cols-2 md:divide-y-0">
          {AREAS.map((a, i) => (
            <li
              key={a.id}
              className={cn(
                "flex items-center gap-3 px-5 py-3",
                "md:border-b md:border-border",
                i % 2 === 0 && "md:border-r",
              )}
            >
              <AreaTile id={a.id} />
              <span className="min-w-0 flex-1">
                <span className="block text-small font-semibold text-ink-900">{a.name}</span>
                <span className="block truncate text-caption text-ink-500">{a.what}</span>
              </span>
              <Switch
                on={s.areas[a.id]}
                label={`Include ${a.name}`}
                disabled={!can}
                onToggle={() =>
                  setS((x) => ({ ...x, areas: { ...x.areas, [a.id]: !x.areas[a.id] } }))
                }
              />
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid items-stretch gap-5 xl:grid-cols-2">
        <Card
          title="How long people have to act"
          hint="The due date a new item gets, unless someone sets one."
          icon={SlidersHorizontal}
          tone="bg-kind-blue/12 text-kind-blue"
        >
          <ul className="flex flex-col gap-3">
            {(["high", "medium", "low"] as Severity[]).map((sev) => (
              <li
                key={sev}
                className="flex items-center justify-between gap-3 rounded-control bg-sunken px-4 py-3"
              >
                <PriorityBadge severity={sev} />
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Fewer days for ${severityLabel[sev]}`}
                    disabled={!can || s.dueDays[sev] <= 1}
                    onClick={() =>
                      setS((x) => ({ ...x, dueDays: { ...x.dueDays, [sev]: x.dueDays[sev] - 1 } }))
                    }
                    className="flex size-8 cursor-pointer items-center justify-center rounded-control border border-border-strong bg-surface text-ink-700 hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Minus className="size-4" aria-hidden="true" />
                  </button>
                  <span className="w-20 text-center text-small font-semibold text-ink-900 tabular-nums">
                    {s.dueDays[sev]} {s.dueDays[sev] === 1 ? "day" : "days"}
                  </span>
                  <button
                    type="button"
                    aria-label={`More days for ${severityLabel[sev]}`}
                    disabled={!can || s.dueDays[sev] >= 30}
                    onClick={() =>
                      setS((x) => ({ ...x, dueDays: { ...x.dueDays, [sev]: x.dueDays[sev] + 1 } }))
                    }
                    className="flex size-8 cursor-pointer items-center justify-center rounded-control border border-border-strong bg-surface text-ink-700 hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="What we check"
          hint="Each area's items come from rules you can change, turn off or add to."
          icon={ClipboardCheck}
          tone="bg-healthy-bg text-healthy"
        >
          <p className="text-small text-ink-700">
            Change a limit (say, notes must be signed within 24 hours instead of 48), who owns a
            rule, or write a new one in a sentence. The next report uses the new rules.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setRules(true)}>
              <SlidersHorizontal className="size-4" aria-hidden="true" /> Manage rules
            </Button>
            <Link
              href="/care/audits"
              className="inline-flex h-10 items-center gap-2 rounded-control border border-border-strong px-4 text-small font-semibold text-ink-900 hover:bg-sunken hover:no-underline"
            >
              <ClipboardCheck className="size-4" aria-hidden="true" /> Open the live check
            </Link>
          </div>
        </Card>
      </div>

      {can && dirty && (
        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-card border border-accent-fill bg-surface px-5 py-3 shadow-overlay">
          <span className="text-caption text-ink-500">
            You have changes that aren&apos;t saved yet.
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setS(data.settings)}>
              Undo changes
            </Button>
            <Button variant="primary" loading={busy} onClick={save}>
              <Save className="size-4" aria-hidden="true" /> Save settings
            </Button>
          </div>
        </div>
      )}
      {!dirty && data.settings.updatedAt && (
        <p className="flex items-center gap-1.5 text-caption text-ink-500">
          <Check className="size-3.5 text-healthy" aria-hidden="true" />
          Saved · version {data.settings.version} · {data.settings.updatedBy},{" "}
          {fmtWhen(data.settings.updatedAt)}
        </p>
      )}

      {rules && (
        <AuditRulesDialog onClose={() => setRules(false)} onRunNow={() => setRules(false)} />
      )}
    </>
  );
}
