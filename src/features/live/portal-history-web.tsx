"use client";

import { ArrowLeft, CalendarDays, ChevronRight, FileText, History, Upload } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MultiSelect, fits } from "@/components/ui/multi-select";
import { SearchField } from "@/components/ui/search-field";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import type {
  HistoryDto,
  HistoryTherapy,
  PortalAppointment,
  PortalDocument,
  PortalPlan,
} from "@/lib/live/portal";
import { historyLine, longDate, planSpan, therapySpan } from "@/lib/live/portal-history";
import { timeOfDay } from "@/lib/live/time";
import { Empty } from "@/features/admin-flow/ui";
import { ErrorNote, Skeleton } from "./bits";
import { DocumentLink } from "./portal-documents-web";
import { friendlyFrequency, GoalProgress } from "./portal-goals";
import type { Run } from "./portal-forms";
import {
  IconTile,
  LinkButton,
  ListPanel,
  openHistory,
  RailPanel,
  VisitKind,
  visitStatus,
  type Go,
} from "./portal-kit";

/** Every therapy so far, finished or not. Read only: nothing here is logged, answered or signed. */
export function HistoryView({ run, go, canSend }: { run: Run; go: Go; canSend: boolean }) {
  const { data, error, reload } = useResource<HistoryDto>(
    "/api/patient/history",
    (e) => e.type === "care",
  );
  const wanted = useSearchParams().get("therapy");
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data)
    return (
      <div role="status" aria-label="Loading" className="space-y-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  const open = data.therapies.find((t) => t.id === wanted);
  // Opening a document marks it read on the portal record, which this page also shows.
  const reading: Run = async (action) => {
    const ok = await run(action);
    if (ok) reload();
    return ok;
  };
  if (open) return <Therapy key={open.id} t={open} run={reading} go={go} />;
  return (
    <>
      {wanted && (
        <p role="status" className="text-small text-ink-700">
          That therapy isn&apos;t in this history. Everything that is, is listed below.
        </p>
      )}
      <TherapyList data={data} run={reading} go={go} canSend={canSend} />
    </>
  );
}

const MANY = 6;

function TherapyList({
  data,
  run,
  go,
  canSend,
}: {
  data: HistoryDto;
  run: Run;
  go: Go;
  canSend: boolean;
}) {
  const [query, setQuery] = useState("");
  const [services, setServices] = useState<string[]>([]);
  const { therapies, other, sent } = data;
  const q = query.trim().toLowerCase();
  const shown = therapies.filter(
    (t) =>
      fits(services, t.service) &&
      (!q || [t.service, t.about, ...t.therapists].join(" ").toLowerCase().includes(q)),
  );
  const groups = [
    { title: "Current", list: shown.filter((t) => t.current) },
    { title: "Finished", list: shown.filter((t) => !t.current) },
  ].filter((g) => g.list.length > 0);
  const extras = other.visits.length + other.documents.length > 0;
  return (
    <>
      {therapies.length >= MANY && (
        <div className="flex flex-wrap gap-2">
          <SearchField
            label="Search your history"
            placeholder="Therapy or therapist"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="w-56">
            <MultiSelect aria-label="Therapy" value={services} onChange={setServices}>
              <option value="">All therapies</option>
              {[...new Set(therapies.map((t) => t.service))].sort().map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </MultiSelect>
          </div>
        </div>
      )}
      {therapies.length === 0 && !extras ? (
        <Empty>
          <p>The history starts after the first visit.</p>
          <Button className="mt-4" onClick={() => go("visits")}>
            See visits
          </Button>
        </Empty>
      ) : (
        groups.length === 0 && therapies.length > 0 && <Empty>No therapy matches.</Empty>
      )}
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="mb-3 text-section font-semibold text-ink-900">{g.title}</h2>
          <ul className={cn("grid gap-4", g.list.length > 1 && "lg:grid-cols-2")}>
            {g.list.map((t) => (
              <li key={t.id}>
                <TherapyCard t={t} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {other.visits.length > 0 && <VisitList title="Other visits" visits={other.visits} />}
      {other.documents.length > 0 && (
        <DocumentList title="Not tied to one therapy" documents={other.documents} run={run} />
      )}
      {canSend && (therapies.length > 0 || sent.length > 0) && (
        <ListPanel
          title="Before Medisense"
          aside={<LinkButton onClick={() => go("documents")}>Send a document</LinkButton>}
        >
          {sent.length === 0 ? (
            <p className="px-5 py-4 text-body text-ink-700">
              Had therapy somewhere else? Send us the reports and they are kept here.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {sent.map((u, i) => (
                <li key={i} className="flex items-center gap-3.5 px-5 py-3.5">
                  <IconTile icon={Upload} />
                  <span className="min-w-0 flex-1">
                    <b className="block text-body break-words text-ink-900">{u.name}</b>
                    <span className="text-small text-ink-500">
                      {u.category} · {longDate(u.at)}
                    </span>
                  </span>
                  <Tag tone="outline">Sent by you</Tag>
                </li>
              ))}
            </ul>
          )}
        </ListPanel>
      )}
    </>
  );
}

function TherapyCard({ t }: { t: HistoryTherapy }) {
  return (
    <button
      type="button"
      onClick={() => openHistory(t.id)}
      className="flex h-full w-full cursor-pointer items-start gap-4 rounded-card border border-border bg-surface p-5 text-left hover:shadow-lift"
    >
      <IconTile icon={History} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <b className="text-section text-ink-900">{t.service}</b>
          <Tag tone={t.current ? "healthy" : "neutral"}>{t.current ? "Current" : "Finished"}</Tag>
        </span>
        <span className="mt-1 block text-small text-ink-700">
          {[therapySpan(t), t.therapists.length > 0 && `With ${t.therapists.join(", ")}`]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="mt-2 block text-small text-ink-500">{historyLine(t)}</span>
      </span>
      <ChevronRight className="mt-2.5 size-5 flex-none text-ink-500" aria-hidden="true" />
    </button>
  );
}

function Therapy({ t, run, go }: { t: HistoryTherapy; run: Run; go: Go }) {
  const [plan, setPlan] = useState<PortalPlan | null>(null);
  return (
    <>
      <div>
        <button
          type="button"
          onClick={() => openHistory()}
          className="inline-flex cursor-pointer items-center gap-1.5 py-1 text-small font-semibold text-accent"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> All therapies
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h2 className="text-h2 font-semibold text-ink-900">{t.service}</h2>
          <Tag tone={t.current ? "healthy" : "neutral"}>{t.current ? "Current" : "Finished"}</Tag>
        </div>
        {t.about && <p className="mt-1 text-body text-ink-700">{t.about}</p>}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {t.goals.length > 0 && (
            <ListPanel title="Goals" count={t.goals.length}>
              <ul className="divide-y divide-border">
                {t.goals.map((g) => (
                  <li key={g.id} className="p-5">
                    <GoalProgress g={g} over={!t.current} />
                  </li>
                ))}
              </ul>
            </ListPanel>
          )}
          {t.plans.length > 0 && (
            <ListPanel title="Plans" count={t.plans.length}>
              <ul className="divide-y divide-border">
                {t.plans.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3.5 px-5 py-3.5">
                    <IconTile icon={FileText} />
                    <span className="min-w-48 flex-1">
                      <b className="block text-body text-ink-900">Version {p.version}</b>
                      <span className="text-small text-ink-500">
                        {planSpan(p)} · With {p.clinician}
                      </span>
                    </span>
                    {p.current && <Tag tone="healthy">Current</Tag>}
                    <Button
                      size="sm"
                      className="h-11 flex-none md:h-9"
                      onClick={() => (p.current ? go("care") : setPlan(p))}
                    >
                      Open <span className="sr-only">version {p.version}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </ListPanel>
          )}
          {t.visits.length > 0 && <VisitList title="Visits" visits={t.visits} />}
          {t.documents.length > 0 && (
            <DocumentList title="Documents" documents={t.documents} run={run} />
          )}
        </div>
        <div className="space-y-5 max-xl:order-first">
          <RailPanel title="At a glance">
            <dl className="mt-2 divide-y divide-border">
              {[
                ["Started", t.from ? longDate(t.from) : "Not recorded"],
                ...(t.current ? [] : [["Finished", t.to ? longDate(t.to) : "Not recorded"]]),
                [
                  t.therapists.length > 1 ? "Therapists" : "Therapist",
                  t.therapists.join(", ") || "Not recorded",
                ],
                ...(t.discharge ? [["Why it finished", t.discharge.reason]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="text-right font-semibold text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
          </RailPanel>
          {t.discharge?.advice && (
            <RailPanel title="Advice for home">
              <p className="mt-2 whitespace-pre-line text-ink-900">{t.discharge.advice}</p>
              <p className="mt-2 text-ink-500">Given {longDate(t.discharge.at)}</p>
            </RailPanel>
          )}
          <RailPanel title="Questions about this?">
            <p className="mt-2 text-ink-700">
              Message the care team, or call <a href="tel:0730004100">07 3000 4100</a>.
            </p>
            <Button className="mt-3" onClick={() => go("messages")}>
              Open Messages
            </Button>
          </RailPanel>
        </div>
      </div>
      {plan && <PlanSheet p={plan} onClose={() => setPlan(null)} />}
    </>
  );
}

/** A plan as it was, with the warning first so nobody takes it for today's. */
function PlanSheet({ p, onClose }: { p: PortalPlan; onClose: () => void }) {
  return (
    <Sheet
      title={`${p.service} plan, version ${p.version}`}
      description={`${planSpan(p)} · With ${p.clinician}`}
      onClose={onClose}
    >
      <PlanAsItWas p={p} />
    </Sheet>
  );
}

function PlanAsItWas({ p }: { p: PortalPlan }) {
  const head = (text: ReactNode) => (
    <h3 className="mt-6 mb-2 text-section font-semibold text-ink-900">{text}</h3>
  );
  return (
    <>
      <p className="rounded-control border border-watch bg-watch-bg px-4 py-3 text-small text-ink-900">
        <strong>Earlier plan.</strong> Don&apos;t follow this one. Ask your therapist before you go
        back to an old activity.
      </p>
      {head("Goals")}
      {p.goals.length === 0 ? (
        <p className="text-small text-ink-500">No goals were shared with this plan.</p>
      ) : (
        <ul className="divide-y divide-border rounded-card border border-border bg-surface">
          {p.goals.map((g) => (
            <li key={g.id} className="p-4">
              <GoalProgress g={g} over />
            </li>
          ))}
        </ul>
      )}
      {p.activities.length > 0 && (
        <>
          {head("Home activities at the time")}
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {p.activities.map((a) => (
              <li key={a.id} className="p-4 text-small text-ink-700">
                <b className="block text-ink-900">{a.name}</b>
                {friendlyFrequency(a.frequency)} · {a.dose}
                {a.instructions && <span className="mt-1 block">{a.instructions}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

const SHOWN = 10;

function VisitList({ title, visits }: { title: string; visits: PortalAppointment[] }) {
  const [most, setMost] = useState(SHOWN);
  return (
    <ListPanel title={title} count={visits.length}>
      <ul className="divide-y divide-border">
        {visits.slice(0, most).map((v) => {
          const [label, tone] = visitStatus(v);
          return (
            <li key={v.id} className="flex items-start gap-3.5 px-5 py-3.5">
              <IconTile icon={CalendarDays} />
              <span className="min-w-0 flex-1">
                <b className="block text-body text-ink-900">
                  {longDate(v.start)}, {timeOfDay(v.start)}
                </b>
                <span className="flex flex-wrap items-center gap-x-3 text-small text-ink-500">
                  <span>{v.clinician}</span>
                  <VisitKind mode={v.mode} />
                </span>
                {v.summary && (
                  <span className="mt-1.5 block text-small whitespace-pre-line text-ink-900">
                    {v.summary}
                  </span>
                )}
              </span>
              <Tag tone={tone}>{label}</Tag>
            </li>
          );
        })}
      </ul>
      {visits.length > most && (
        <div className="border-t border-border px-5 py-3">
          <Button size="sm" onClick={() => setMost(most + 20)}>
            Show more ({visits.length - most} left)
          </Button>
        </div>
      )}
    </ListPanel>
  );
}

function DocumentList({
  title,
  documents,
  run,
}: {
  title: string;
  documents: PortalDocument[];
  run: Run;
}) {
  return (
    <ListPanel title={title} count={documents.length}>
      <ul className="divide-y divide-border">
        {documents.map((doc) => (
          <li key={doc.id} className="flex flex-wrap items-center gap-3.5 px-5 py-3.5">
            <IconTile icon={FileText} />
            <span className="min-w-48 flex-1">
              <b className="block text-body text-ink-900">{doc.title}</b>
              <span className="text-small text-ink-500">
                {[doc.kind, doc.date && longDate(doc.date), doc.version]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <DocumentLink doc={doc} run={run} />
          </li>
        ))}
      </ul>
    </ListPanel>
  );
}
