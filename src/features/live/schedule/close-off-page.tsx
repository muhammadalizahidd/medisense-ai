"use client";

import { Clock3, ListChecks, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { StageCard } from "@/components/ui/stage-card";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import { businessDaysNotice } from "@/lib/live/close-off";
import { dayOf, minuteOf } from "@/lib/live/schedule-view";
import type { AppointmentDto, TherapistHomeDto } from "@/lib/live/types";
import { EmptyNote, ErrorNote, Skeleton } from "../bits";
import { CloseOffSheet } from "../close-off-sheet";
import { ops } from "../ops-bits";
import { clock12, dayMonth, weekdayShort } from "./format";

/* To close off: every past visit with no attendance recorded, Late (more than 2 business days)
   then Due. Attended opens inline and records the check-in and check-out the visit never had.
   Facts only: no billing words. Admin handles everything after close-off. */

const hm = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const at = (v: AppointmentDto, time: string) =>
  new Date(`${dayOf(v.start)}T${time}:00+10:00`).toISOString();

export function CloseOffPage() {
  const router = useRouter();
  const home = useResource<TherapistHomeDto>("/api/care/therapist", (e) => e.type === "care");
  const now = useNow();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ id: string; initial: "dna" | "cancel" } | null>(null);
  const [form, setForm] = useState({ from: "", to: "", travel: "", who: "Patient" });
  const [busy, setBusy] = useState(false);
  const rows = home.data?.toRecord;

  const { late, due } = useMemo(() => {
    const list = [...(rows ?? [])].sort((a, b) => a.start.localeCompare(b.start));
    const isLate = (v: AppointmentDto) =>
      now !== null && businessDaysNotice(new Date(v.start), new Date(now)) > 2;
    return { late: list.filter(isLate), due: list.filter((v) => !isLate(v)) };
  }, [rows, now]);

  if (home.error && !home.data) return <ErrorNote message={home.error} onRetry={home.reload} />;
  if (!rows || now === null) return <Skeleton className="h-[480px]" />;

  const attend = async (
    v: AppointmentDto,
    f: { from: string; to: string; travel: string; who: string },
  ) => {
    const inn = await ops(
      `/api/visits/${v.id}/checkin`,
      {
        attendees: f.who.trim() || "Patient",
        safe: true,
        notes: f.travel ? `Travel to visit ${f.travel} min` : "",
        at: at(v, f.from),
      },
      "",
    );
    if (!inn) return false;
    return Boolean(await ops(`/api/visits/${v.id}/checkout`, { at: at(v, f.to) }, ""));
  };
  const openRow = (v: AppointmentDto) => {
    setOpen(open === v.id ? null : v.id);
    setForm({ from: hm(minuteOf(v.start)), to: hm(minuteOf(v.end)), travel: "", who: "Patient" });
  };
  const confirm = async (v: AppointmentDto) => {
    setBusy(true);
    const ok = await attend(v, form);
    setBusy(false);
    if (ok) router.push(`/therapist/sessions/${v.id}`);
  };
  const markMany = async () => {
    setBusy(true);
    for (const id of picked) {
      const v = rows.find((r) => r.id === id);
      if (v)
        await attend(v, {
          from: hm(minuteOf(v.start)),
          to: hm(minuteOf(v.end)),
          travel: "",
          who: "Patient",
        });
    }
    setBusy(false);
    setPicked([]);
    home.reload();
  };

  const group = (label: string, list: AppointmentDto[], tone: "over" | "watch") =>
    list.length === 0 ? null : (
      <>
        <tr className="bg-sunken">
          <td
            colSpan={6}
            className={cn(
              "px-4 py-2 text-caption font-bold tracking-wide uppercase",
              tone === "over" ? "text-over" : "text-watch",
            )}
          >
            {label} · {list.length}
          </td>
        </tr>
        {list.map((v) => {
          const days = businessDaysNotice(new Date(v.start), new Date(now));
          return (
            <Fragment key={v.id}>
              <tr className="border-t border-border align-top">
                <td className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${v.clientName}`}
                    className="size-4 accent-accent-fill"
                    checked={picked.includes(v.id)}
                    onChange={(e) =>
                      setPicked(
                        e.target.checked ? [...picked, v.id] : picked.filter((x) => x !== v.id),
                      )
                    }
                  />
                </td>
                <td className="py-3 pr-3 text-small">
                  <b className="block text-ink-900">
                    {weekdayShort(dayOf(v.start))} {dayMonth(dayOf(v.start))}
                  </b>
                  <span className="text-caption text-ink-500">
                    {clock12(v.start)} ·{" "}
                    {Math.round((Date.parse(v.end) - Date.parse(v.start)) / 60_000)} min
                  </span>
                </td>
                <td className="py-3 pr-3 text-small">
                  <b className="block text-ink-900">{v.clientName}</b>
                  <span className="text-caption text-ink-500">{v.discipline}</span>
                </td>
                <td className="py-3 pr-3 text-small text-ink-700">
                  {v.series ? `Session ${v.series.index} of ${v.series.total}` : "Visit"}
                  <span className="block text-caption text-ink-500">
                    {v.modality === "Telehealth" ? "Telehealth" : "In person"}
                  </span>
                </td>
                <td className="py-3 pr-3">
                  <Tag tone={tone === "over" ? "over" : "watch"}>
                    {days <= 0 ? "Due today" : `${days} business day${days === 1 ? "" : "s"} late`}
                  </Tag>
                  <span className="mt-1 block text-caption text-ink-500">
                    {v.note ? "Note started" : "No note yet"}
                  </span>
                </td>
                <td className="py-3 pr-4">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="primary" onClick={() => openRow(v)}>
                      Attended
                    </Button>
                    <Button size="sm" onClick={() => setSheet({ id: v.id, initial: "dna" })}>
                      Did not attend
                    </Button>
                    <Button size="sm" onClick={() => setSheet({ id: v.id, initial: "cancel" })}>
                      Cancelled
                    </Button>
                  </div>
                </td>
              </tr>
              {open === v.id && (
                <tr className="bg-sunken">
                  <td />
                  <td colSpan={5} className="px-0 py-3 pr-4">
                    <div className="grid gap-3 md:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)_auto] md:items-end">
                      <label className="flex flex-col gap-1">
                        <span className="label-caps text-ink-500">Started</span>
                        <input
                          type="time"
                          className={inputClass}
                          value={form.from}
                          onChange={(e) => setForm({ ...form, from: e.target.value })}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="label-caps text-ink-500">Finished</span>
                        <input
                          type="time"
                          className={inputClass}
                          value={form.to}
                          onChange={(e) => setForm({ ...form, to: e.target.value })}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="label-caps text-ink-500">Travel to visit (min)</span>
                        <input
                          inputMode="numeric"
                          className={inputClass}
                          value={form.travel}
                          onChange={(e) =>
                            setForm({ ...form, travel: e.target.value.replace(/\D/g, "") })
                          }
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="label-caps text-ink-500">Who was there</span>
                        <input
                          className={inputClass}
                          value={form.who}
                          onChange={(e) => setForm({ ...form, who: e.target.value })}
                        />
                      </label>
                      <div className="flex gap-2">
                        <Button onClick={() => setOpen(null)}>Cancel</Button>
                        <Button
                          variant="primary"
                          loading={busy}
                          disabled={form.to <= form.from}
                          onClick={() => void confirm(v)}
                        >
                          Confirm and open note
                        </Button>
                      </div>
                    </div>
                    {form.to <= form.from && (
                      <p className="mt-1 text-caption font-medium text-over">
                        Finished must be after started.
                      </p>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </>
    );

  return (
    <div className="flex flex-col gap-4">
      <header>
        <PageTitle className="text-title font-bold text-ink-900">To close off</PageTitle>
        <p className="text-small text-ink-500">
          Record what happened at each past visit · within 2 business days
        </p>
      </header>
      <div className="kpi-row">
        <StageCard
          icon={ListChecks}
          label="To close off"
          value={rows.length}
          sub="past visits"
          tone="available"
        />
        <StageCard
          icon={TriangleAlert}
          label="Late"
          value={late.length}
          sub="more than 2 business days"
          tone="over"
        />
        <StageCard
          icon={Clock3}
          label="Due"
          value={due.length}
          sub="today or tomorrow"
          tone="watch"
        />
      </div>
      {rows.length === 0 ? (
        <EmptyNote title="Every past visit is closed off." />
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className="bg-sunken text-caption font-bold tracking-wide text-ink-500 uppercase">
                <th className="w-10 px-4 py-2" />
                <th className="py-2 pr-3">Visit</th>
                <th className="py-2 pr-3">Patient</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-4 text-right">Close off</th>
              </tr>
            </thead>
            <tbody>
              {group("Late", late, "over")}
              {group("Due", due, "watch")}
            </tbody>
          </table>
        </div>
      )}
      {picked.length > 0 && (
        <div
          role="status"
          className="sticky bottom-4 flex items-center justify-between gap-4 rounded-card bg-select px-5 py-3 text-on-select"
        >
          <span className="text-small">
            {picked.length} selected · booked times are used unless you change them
          </span>
          <div className="flex gap-2">
            <Button onClick={() => setPicked([])}>Clear</Button>
            <Button variant="primary" loading={busy} onClick={() => void markMany()}>
              Mark {picked.length} as attended
            </Button>
          </div>
        </div>
      )}
      <p className="text-caption text-ink-500">
        Closing off records what happened. Admin takes care of everything after that.
      </p>
      {sheet && (
        <CloseOffSheet
          visitId={sheet.id}
          initial={sheet.initial}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            home.reload();
          }}
        />
      )}
    </div>
  );
}
