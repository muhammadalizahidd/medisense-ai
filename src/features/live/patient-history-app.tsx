"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import {
  AppCard,
  AppEmpty,
  AppFacts,
  AppList,
  AppRow,
  AppScreen,
  AppSection,
  AppSheet,
  SkeletonList,
} from "@/features/mobile/ui";
import { useResource } from "@/lib/live/client";
import type { HistoryDto, HistoryTherapy, PortalDocument, PortalPlan } from "@/lib/live/portal";
import { historyLine, longDate, planSpan, therapySpan } from "@/lib/live/portal-history";
import { ErrorNote } from "./bits";
import { DocumentText } from "./portal-documents-web";
import { friendlyFrequency, goalStanding } from "./portal-goals";
import { visitStatus } from "./portal-kit";

/** Every therapy so far, on the phone: the same record as the website's History. */
export function AppHistory() {
  const { data, error, reload } = useResource<HistoryDto>(
    "/api/patient/history",
    (e) => e.type === "care",
  );
  const [open, setOpen] = useState<string | null>(null);
  const [doc, setDoc] = useState<PortalDocument | null>(null);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <SkeletonList rows={3} />;
  const therapy = data.therapies.find((t) => t.id === open);
  const groups = [
    { title: "Current", list: data.therapies.filter((t) => t.current) },
    { title: "Finished", list: data.therapies.filter((t) => !t.current) },
  ].filter((g) => g.list.length > 0);
  const { visits, documents } = data.other;
  if (groups.length + visits.length + documents.length + data.sent.length === 0)
    return (
      <AppEmpty icon="folder" title="No history yet">
        The history starts after the first visit.
      </AppEmpty>
    );
  return (
    <>
      {groups.map((g) => (
        <AppSection key={g.title} title={g.title}>
          <AppList>
            {g.list.map((t) => (
              <AppRow
                key={t.id}
                icon="care"
                title={t.service}
                titleLines={2}
                subtitle={
                  <>
                    <span className="block">{therapySpan(t)}</span>
                    <span className="block">{historyLine(t)}</span>
                  </>
                }
                subtitleLines={3}
                onClick={() => setOpen(t.id)}
              />
            ))}
          </AppList>
        </AppSection>
      ))}
      {visits.length > 0 && <Visits title="Other Visits" visits={visits} />}
      {documents.length > 0 && (
        <Documents title="Other Documents" documents={documents} onOpen={setDoc} />
      )}
      {data.sent.length > 0 && (
        <AppSection title="Before Medisense" subtitle="Sent by you">
          <AppList>
            {data.sent.map((u, i) => (
              <AppRow
                key={i}
                icon="upload"
                title={u.name}
                titleLines={2}
                subtitle={`${u.category} · ${longDate(u.at)}`}
                trailing={<span />}
              />
            ))}
          </AppList>
        </AppSection>
      )}
      {therapy && <TherapyScreen t={therapy} onDoc={setDoc} onClose={() => setOpen(null)} />}
      {doc && (
        <AppSheet size="large" title={doc.title} onClose={() => setDoc(null)}>
          <DocumentText parts={doc.parts} />
        </AppSheet>
      )}
    </>
  );
}

function TherapyScreen({
  t,
  onDoc,
  onClose,
}: {
  t: HistoryTherapy;
  onDoc: (d: PortalDocument) => void;
  onClose: () => void;
}) {
  const [plan, setPlan] = useState<PortalPlan | null>(null);
  return (
    <>
      <AppScreen title={t.service} eyebrow={t.current ? "Current" : "Finished"} onClose={onClose}>
        <AppFacts
          rows={[
            ["Started", t.from ? longDate(t.from) : "Not recorded"],
            ...(t.current
              ? []
              : [["Finished", t.to ? longDate(t.to) : "Not recorded"] as [string, string]]),
            [
              t.therapists.length > 1 ? "Therapists" : "Therapist",
              t.therapists.join(", ") || "Not recorded",
            ],
            ...(t.discharge ? [["Why it finished", t.discharge.reason] as [string, string]] : []),
          ]}
        />
        {t.discharge?.advice && (
          <AppCard title="Advice for Home">
            <p className="text-app-body whitespace-pre-line text-ink-900">{t.discharge.advice}</p>
          </AppCard>
        )}
        {t.goals.length > 0 && (
          <AppSection title="Goals">
            <Goals goals={t.goals} over={!t.current} />
          </AppSection>
        )}
        {t.plans.length > 0 && (
          <AppSection title="Plans">
            <AppList>
              {t.plans.map((p) => (
                <AppRow
                  key={p.id}
                  icon="plan"
                  tone="green"
                  title={`Version ${p.version}`}
                  subtitle={planSpan(p)}
                  subtitleLines={2}
                  status={p.current ? <Tag tone="healthy">Current</Tag> : undefined}
                  // The current plan is under My plan, where it can be logged and answered.
                  trailing={p.current ? <span /> : undefined}
                  onClick={p.current ? undefined : () => setPlan(p)}
                />
              ))}
            </AppList>
          </AppSection>
        )}
        {t.visits.length > 0 && <Visits title="Visits" visits={t.visits} />}
        {t.documents.length > 0 && (
          <Documents title="Documents" documents={t.documents} onOpen={onDoc} />
        )}
      </AppScreen>
      {plan && (
        <AppSheet
          size="large"
          title={`${plan.service} Plan, Version ${plan.version}`}
          onClose={() => setPlan(null)}
        >
          <div className="flex flex-col gap-4">
            <p className="rounded-card border border-watch bg-watch-bg p-3.5 text-small text-ink-900">
              <strong>Earlier plan.</strong> Don&apos;t follow this one. Ask your therapist before
              you go back to an old activity.
            </p>
            <p className="text-small text-ink-500">
              {planSpan(plan)} · With {plan.clinician}
            </p>
            <Goals goals={plan.goals} over />
            {plan.activities.map((a) => (
              <AppCard key={a.id} title={a.name}>
                <p className="text-small text-ink-700">
                  {friendlyFrequency(a.frequency)} · {a.dose}
                  {a.instructions && <span className="mt-1 block">{a.instructions}</span>}
                </p>
              </AppCard>
            ))}
          </div>
        </AppSheet>
      )}
    </>
  );
}

function Goals({ goals, over }: { goals: PortalPlan["goals"]; over: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {goals.map((g) => {
        const standing = goalStanding(g, over);
        const value = (v: string) => (v ? `${v}${g.unit ? ` ${g.unit}` : ""}` : "Not recorded");
        return (
          <AppCard key={g.id}>
            <p className="text-app-row font-bold text-ink-900">{g.title || g.description}</p>
            {standing && (
              <p className="mt-1.5">
                <Tag tone={standing.tone}>{standing.label}</Tag>
              </p>
            )}
            <dl className="mt-3 grid grid-cols-3 gap-2 text-small text-ink-900">
              {[
                ["Started", g.baseline],
                [over ? "Ended" : "Now", g.current],
                ["Aim", g.target],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="font-semibold break-words">{value(v ?? "")}</dd>
                </div>
              ))}
            </dl>
          </AppCard>
        );
      })}
    </div>
  );
}

function Visits({ title, visits }: { title: string; visits: HistoryTherapy["visits"] }) {
  const [most, setMost] = useState(10);
  return (
    <AppSection title={title}>
      <div className="flex flex-col gap-3">
        <AppCard>
          <ul className="divide-y divide-border">
            {visits.slice(0, most).map((v) => {
              const [label, tone] = visitStatus(v);
              return (
                <li key={v.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="flex items-center justify-between gap-2">
                    <b className="text-app-body text-ink-900">{longDate(v.start)}</b>
                    <Tag tone={tone}>{label}</Tag>
                  </p>
                  <p className="text-small text-ink-500">{v.clinician}</p>
                  {v.summary && (
                    <p className="mt-1 text-small whitespace-pre-line text-ink-900">{v.summary}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </AppCard>
        {visits.length > most && (
          <Button className="self-start max-md:h-11" onClick={() => setMost(most + 20)}>
            Show more ({visits.length - most} left)
          </Button>
        )}
      </div>
    </AppSection>
  );
}

function Documents({
  title,
  documents,
  onOpen,
}: {
  title: string;
  documents: PortalDocument[];
  onOpen: (d: PortalDocument) => void;
}) {
  return (
    <AppSection title={title}>
      <AppList>
        {documents.map((d) => (
          <AppRow
            key={d.id}
            icon="document"
            title={d.title}
            titleLines={2}
            subtitle={[d.kind, d.date && longDate(d.date)].filter(Boolean).join(" · ")}
            trailing={d.parts.length === 0 ? <span /> : undefined}
            onClick={d.parts.length ? () => onOpen(d) : undefined}
          />
        ))}
      </AppList>
    </AppSection>
  );
}
