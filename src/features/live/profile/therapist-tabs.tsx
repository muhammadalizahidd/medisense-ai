"use client";

import { FileText, Search, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import type { AssessRow } from "@/lib/live/assess";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { api } from "@/lib/live/client";
import { birthDate, relativeTime, shortDate, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, ClientDetailDto } from "@/lib/live/types";
import { VisitList } from "../visit-list";
import { Panel } from "../bits";
import { Chip } from "../unified/bits";

type Category = "all" | "reports" | "letters" | "consent" | "uploads";

type DocRow = {
  id: string;
  name: string;
  category: Exclude<Category, "all">;
  meta: string;
  at: string;
  href: string;
  state: string | null;
};

const categoryOf = (kind: string): DocRow["category"] =>
  /report/i.test(kind)
    ? "reports"
    : /referral|letter/i.test(kind)
      ? "letters"
      : /consent/i.test(kind)
        ? "consent"
        : "uploads";

const input =
  "min-h-10 w-full rounded-control border border-border-strong bg-surface px-3 text-small text-ink-900 placeholder:text-ink-500";

/** One table of everything on file for the patient: uploads, referral letters, consents and signed reports. */
export function TherapistDocuments({
  p,
  assessments,
  base,
}: {
  p: ClientDetailDto;
  assessments: AssessRow[];
  base: string;
}) {
  const [cat, setCat] = useState<Category>("all");
  const [q, setQ] = useState("");
  const rows = useMemo<DocRow[]>(() => {
    const files: DocRow[] = p.documents.map((d) => ({
      id: d.id,
      name: d.name,
      category: categoryOf(d.kind),
      meta: `${d.kind} · ${Math.max(1, Math.round(d.size / 1024))} KB · ${d.uploadedBy}`,
      at: d.at,
      href: `/api/documents/${d.id}`,
      state: d.status && d.status !== "Accepted" ? d.status : null,
    }));
    const reports: DocRow[] = assessments
      .filter((a) => a.signedAt)
      .map((a) => ({
        id: a.id,
        name: `${a.support} assessment report · ${a.ref}`,
        category: "reports" as const,
        meta: `Report · ${a.clinician}`,
        at: a.signedAt ?? a.updatedAt,
        href: `/api/care/assessments/${a.id}/pdf`,
        state: "Signed",
      }));
    return [...files, ...reports].sort((a, b) => b.at.localeCompare(a.at));
  }, [p.documents, assessments]);

  const count = (c: Category) =>
    c === "all" ? rows.length : rows.filter((r) => r.category === c).length;
  const shown = rows.filter(
    (r) =>
      (cat === "all" || r.category === cat) &&
      r.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const toSign = assessments.filter((a) => a.status === "Pending Signature" && !a.signedAt);

  return (
    <div className="flex flex-col gap-4">
      {toSign.length > 0 && (
        <div
          role="note"
          className="flex flex-wrap items-center gap-3 rounded-card border border-watch-dot bg-watch-bg px-5 py-3 text-small text-ink-900"
        >
          <TriangleAlert className="size-4 flex-none text-watch" aria-hidden="true" />
          <span>
            <strong>Needs action:</strong>{" "}
            {toSign.map((a) => `${a.support} report to sign`).join(" · ")}
          </span>
          <ButtonLink
            href={`${base}/assessments/${toSign[0]?.id}`}
            variant="secondary"
            size="sm"
            className="ml-auto"
          >
            Open
          </ButtonLink>
        </div>
      )}
      <Panel title="Documents & reports">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segmented
            label="Document type"
            options={[
              { id: "all" as const, label: "All", count: count("all") },
              { id: "reports" as const, label: "Reports", count: count("reports") },
              { id: "letters" as const, label: "Referrals & letters", count: count("letters") },
              { id: "consent" as const, label: "Consent", count: count("consent") },
              { id: "uploads" as const, label: "Uploads", count: count("uploads") },
            ]}
            value={cat}
            onChange={setCat}
          />
          <label className="relative ml-auto block w-full sm:w-64">
            <span className="sr-only">Search documents</span>
            <Search
              className="pointer-events-none absolute top-3 left-3 size-4 text-ink-500"
              aria-hidden="true"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search documents"
              className={`${input} pl-9`}
            />
          </label>
        </div>
        {shown.length === 0 ? (
          <p className="rounded-control border border-dashed border-border-strong px-4 py-8 text-center text-small text-ink-500">
            {rows.length === 0 ? "No documents yet." : "Nothing matches."}
          </p>
        ) : (
          <table className="w-full text-small">
            <thead>
              <tr className="bg-sunken text-left">
                <th className="px-3 py-2 label-caps">Document</th>
                <th className="hidden px-3 py-2 label-caps md:table-cell">Added</th>
                <th className="px-3 py-2 text-right label-caps">Open</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-3">
                      <FileText className="size-4 flex-none text-accent" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-ink-900">{r.name}</span>
                        <span className="block text-caption text-ink-500">{r.meta}</span>
                      </span>
                      {r.state && <Chip tone="neutral">{r.state}</Chip>}
                    </span>
                  </td>
                  <td className="hidden px-3 py-2.5 text-ink-700 md:table-cell">
                    {shortDate(r.at)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <ButtonLink
                      href={r.href}
                      size="sm"
                      variant="secondary"
                      target="_blank"
                      rel="noopener"
                    >
                      Open
                    </ButtonLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

function Card({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-section font-semibold text-ink-900">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-dashed divide-border-strong text-small">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 py-2">
          <dt className="text-ink-500">{k}</dt>
          <dd className="text-right font-semibold text-ink-900">{v || "Not given"}</dd>
        </div>
      ))}
    </dl>
  );
}

const stateTone = (s: string) =>
  s === "Given" || s === "Verified"
    ? "healthy"
    : s === "Refused" || s === "Expired"
      ? "over"
      : "neutral";

/** Read-only summary of the record in cards, with the completeness bar the frame shows. */
export function TherapistDetails({
  p,
  summary,
}: {
  p: ClientDetailDto;
  summary: PatientSummaryDto | undefined;
}) {
  const percent = summary?.completeness.percent ?? p.completeness ?? 0;
  const missing = summary?.completeness.missing ?? p.missing ?? [];
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-h2 font-bold text-ink-900">
            Profile {percent}%{" "}
            <span className="text-small font-normal text-ink-500">
              {missing.length ? `${missing.length} missing` : "complete"}
            </span>
          </h2>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-tag bg-sunken">
          <div className="h-full bg-accent-fill" style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
        {missing.length > 0 && (
          <p className="mt-3 text-small text-ink-700">
            Missing: {missing.join(" · ").toLowerCase()}
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Personal">
          <Rows
            rows={[
              ["Name", p.name],
              ["Born", p.dateOfBirth ? birthDate(p.dateOfBirth) : ""],
              ["Record number", p.mrn ?? ""],
            ]}
          />
        </Card>
        <Card title="Phone, email and address">
          <Rows
            rows={[
              ["Phone", p.phone ?? ""],
              ["Email", p.email ?? ""],
              ["Suburb", `${p.suburb ?? ""}${p.region ? `, ${p.region}` : ""}`],
            ]}
          />
        </Card>
        <Card title="Contacts and authority">
          {summary?.contacts.length ? (
            <ul className="divide-y divide-dashed divide-border-strong text-small">
              {summary.contacts.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 py-2">
                  <span>
                    <b className="text-ink-900">{c.name}</b> · {c.role.toLowerCase()}
                    {c.responsibilities.length > 0 && (
                      <span className="block text-caption text-ink-500">
                        {c.responsibilities.join(" · ").toLowerCase()}
                      </span>
                    )}
                  </span>
                  <Chip tone={stateTone(c.state)}>{c.state}</Chip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-small text-ink-500">No contacts on file.</p>
          )}
          {p.emergencyContact && (
            <p className="mt-2 text-caption text-ink-500">
              Emergency: {p.emergencyContact.name} · {p.emergencyContact.relationship} ·{" "}
              {p.emergencyContact.phone}
            </p>
          )}
        </Card>
        <Card title="Consent">
          {summary?.consents.length ? (
            <ul className="divide-y divide-dashed divide-border-strong text-small">
              {summary.consents.map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-ink-900">{c.label}</span>
                  <Chip tone={stateTone(c.state)}>{c.state}</Chip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-small text-ink-500">No consent recorded.</p>
          )}
        </Card>
        <Card title="Funding">
          <Rows rows={[["Funding", p.funding]]} />
        </Card>
        <Card title="Clinical context">
          <Rows
            rows={[
              ["Precautions", p.precautions ?? "None recorded"],
              ["Notes", p.notes ?? ""],
            ]}
          />
        </Card>
        <Card title="Referrals">
          {p.referrals.length ? (
            <ul className="flex flex-col gap-1 text-small">
              {p.referrals.map((r) => (
                <li key={r.id} className="font-mono text-ink-900">
                  {r.reference}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-small text-ink-500">No referrals linked.</p>
          )}
        </Card>
      </div>
      <p className="text-caption text-ink-500">
        Who can see this record: you and the clinicians treating {p.name.split(" ")[0]}, and the
        office. Patients never see clinical notes, risks or recordings.
      </p>
    </div>
  );
}

const ACTIVITY_FILTERS = ["all", "visits", "notes", "plans", "messages"] as const;
type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

const activityKind = (action: string): Exclude<ActivityFilter, "all"> | "other" =>
  /visit|attend|cancel|book|check/i.test(action)
    ? "visits"
    : /note|sign|report|assessment/i.test(action)
      ? "notes"
      : /plan|goal|review|discharge/i.test(action)
        ? "plans"
        : /message|sms|email/i.test(action)
          ? "messages"
          : "other";

/** The activity feed with the filter pills and search the frame shows. */
export function TherapistHistory({ p }: { p: ClientDetailDto }) {
  const [f, setF] = useState<ActivityFilter>("all");
  const [q, setQ] = useState("");
  const shown = p.activity.filter(
    (a) =>
      (f === "all" || activityKind(a.action) === f) &&
      `${a.action} ${a.actor}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Panel title="Activity">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="Activity type"
          options={ACTIVITY_FILTERS.map((x) => ({
            id: x,
            label: x === "all" ? "All" : x[0]?.toUpperCase() + x.slice(1),
          }))}
          value={f}
          onChange={setF}
        />
        <label className="ml-auto block w-full sm:w-64">
          <span className="sr-only">Search activity</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search activity"
            className={input}
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="text-small text-ink-500">Nothing matches.</p>
      ) : (
        <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
          {shown.slice(0, 60).map((a) => (
            <li key={a.id} className="relative text-small">
              <i
                aria-hidden="true"
                className="absolute top-1.5 -left-5.5 size-2.5 rounded-full border-2 border-surface bg-accent-fill"
              />
              <span className="block">{a.action}</span>
              <span className="text-caption text-ink-500">
                {a.actor}, {relativeTime(a.at)}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-caption text-ink-500">
        Earlier records are read-only.{" "}
        <Link href="/therapist/records" className="font-semibold text-accent">
          Open records
        </Link>
      </p>
    </Panel>
  );
}

const PAGE = 10;

/** Visits in the order a therapist works them: what is ahead, what needs closing off, then history by month. */
export function TherapistVisits({
  visits,
  now,
  onChanged,
}: {
  visits: AppointmentDto[];
  now: number;
  onChanged: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [discipline, setDiscipline] = useState("all");

  const kept = visits.filter((v) => discipline === "all" || v.discipline === discipline);
  const upcoming = kept
    .filter((v) => v.status === "booked" && new Date(v.end).getTime() >= now)
    .sort((a, b) => a.start.localeCompare(b.start));
  const toClose = kept
    .filter((v) => v.status === "booked" && new Date(v.end).getTime() < now)
    .sort((a, b) => b.start.localeCompare(a.start));
  const past = kept
    .filter((v) => v.status !== "booked")
    .sort((a, b) => b.start.localeCompare(a.start));
  const pages = Math.max(1, Math.ceil(past.length / PAGE));
  const shown = past.slice((page - 1) * PAGE, page * PAGE);
  const byMonth = shown.reduce<Record<string, AppointmentDto[]>>((acc, v) => {
    const key = new Date(v.start).toLocaleDateString("en-AU", { month: "long", year: "numeric" });
    (acc[key] ??= []).push(v);
    return acc;
  }, {});
  const disciplines = [...new Set(visits.map((v) => v.discipline))];

  async function didNotAttend() {
    setBusy(true);
    setError(null);
    try {
      for (const id of picked)
        await api(`/api/visits/${id}/outcome`, { body: { outcome: "no-show" } });
      setPicked([]);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't record that.");
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  const tile = (label: string, value: number, hot = false) => (
    <div
      className={`rounded-control px-3.5 py-2.5 ${hot ? "bg-over-bg text-over" : "bg-sunken text-ink-900"}`}
    >
      <p className="label-caps">{label}</p>
      <p className="text-section font-bold">{value}</p>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile("Upcoming", upcoming.length)}
        {tile("To close off", toClose.length, toClose.length > 0)}
        {tile("Completed", visits.filter((v) => v.status === "completed").length)}
        {tile("Did not attend", visits.filter((v) => v.status === "no-show").length)}
      </div>
      {disciplines.length > 1 && (
        <Segmented
          label="Therapy"
          options={[
            { id: "all", label: "All therapies" },
            ...disciplines.map((d) => ({ id: d, label: d })),
          ]}
          value={discipline}
          onChange={(d) => {
            setDiscipline(d);
            setPage(1);
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-small text-over">
          {error}
        </p>
      )}

      <Panel title={`Upcoming ${upcoming.length}`}>
        <VisitList
          visits={upcoming}
          show="therapist"
          onChanged={onChanged}
          emptyText="Nothing booked ahead."
        />
      </Panel>

      {toClose.length > 0 && (
        <Panel title={`To close off ${toClose.length}`}>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-small">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={picked.length === toClose.length}
                onChange={(e) => setPicked(e.target.checked ? toClose.map((v) => v.id) : [])}
              />
              Select all
            </label>
            {picked.length > 0 && (
              <>
                <span className="text-ink-500">{picked.length} selected</span>
                <Button size="sm" variant="secondary" disabled={busy} onClick={didNotAttend}>
                  Did not attend
                </Button>
              </>
            )}
            <span className="ml-auto text-caption text-ink-500">
              Open a visit to mark it attended and write the note.
            </span>
          </div>
          <ul className="divide-y divide-border">
            {toClose.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2.5 text-small">
                <input
                  type="checkbox"
                  aria-label={`Select ${shortDate(v.start)}`}
                  checked={picked.includes(v.id)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked ? [...picked, v.id] : picked.filter((x) => x !== v.id),
                    )
                  }
                />
                <span className="w-28 flex-none">
                  <b className="block text-ink-900">{timeOfDay(v.start)}</b>
                  <span className="text-caption text-ink-500">{shortDate(v.start)}</span>
                </span>
                <span className="min-w-0 flex-1 text-ink-700">
                  {v.discipline} · {v.therapistName}
                </span>
                <ButtonLink href={`/therapist/sessions/${v.id}`} size="sm" variant="secondary">
                  Open visit
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title={`Past visits ${past.length}`}>
        {Object.entries(byMonth).map(([month, list]) => (
          <section key={month} className="mb-4 last:mb-0">
            <h3 className="mb-2 label-caps">{month}</h3>
            <VisitList visits={list} show="therapist" onChanged={onChanged} emptyText="" />
          </section>
        ))}
        {past.length === 0 && <p className="text-small text-ink-500">No past visits yet.</p>}
        {pages > 1 && (
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-small">
            <span className="text-ink-500">
              Page {page} of {pages}
            </span>
            <span className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page === pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </span>
          </div>
        )}
      </Panel>
    </div>
  );
}
