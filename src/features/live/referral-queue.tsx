"use client";

import {
  AlertTriangle,
  ChevronRight,
  CircleCheck,
  Landmark,
  Stethoscope,
  Wallet,
  Copy,
  ExternalLink,
  FileQuestion,
  Plus,
  Search,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState, type MouseEvent } from "react";
import { ButtonLink } from "@/components/ui/button";
import { MetricBand } from "@/components/ui/metric-band";
import { PageHeader } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { Tag, type TagTone } from "@/components/ui/tag";
import { useResource } from "@/lib/live/client";
import { isFinal, type ReferralStatus } from "@/lib/live/referral";
import { relativeTime } from "@/lib/live/time";
import type { ReferralSummaryDto } from "@/lib/live/types";
import { TableFrame } from "@/components/ui/table-frame";
import { Sheet } from "@/components/ui/sheet";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "./bits";
import { ReferralIntake } from "./intake/referral-intake";

export const referralTone: Record<ReferralStatus, TagTone> = {
  Submitted: "available",
  "Needs Information": "monitor",
  "Under Admin Review": "available",
  "Clinical Triage": "live",
  "Funding Review": "live",
  Waitlisted: "neutral",
  Accepted: "healthy",
  Declined: "over",
  Withdrawn: "neutral",
  Closed: "neutral",
};

export function ReferralStatusTag({ status }: { status: ReferralStatus }) {
  return <Tag tone={referralTone[status]}>{status}</Tag>;
}

type Filter = "open" | "intake" | "info" | "triage" | "funding" | "waitlist" | "done";

const filters: Record<Filter, (r: ReferralSummaryDto) => boolean> = {
  open: (r) => !isFinal(r.status) && r.status !== "Accepted",
  intake: (r) => r.status === "Under Admin Review" || r.status === "Submitted",
  info: (r) => r.status === "Needs Information",
  triage: (r) => r.status === "Clinical Triage",
  funding: (r) => r.status === "Funding Review",
  waitlist: (r) => r.status === "Waitlisted",
  done: (r) => isFinal(r.status) || r.status === "Accepted",
};

/** Admin module A02: every referral, from arrival to acceptance, with what needs doing next. */
export function ReferralQueue({
  embedded = false,
}: {
  /** Inside the Patients page, which brings its own title. */
  embedded?: boolean;
} = {}) {
  const { data, error, loading, reload } = useResource<{ referrals: ReferralSummaryDto[] }>(
    "/api/care/referrals",
    (event) => event.type === "care",
  );
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  /** A plain click opens the intake modal; a modified click keeps the link's own behaviour. */
  const openIntake = (id: string) => ({
    "data-row-link": "",
    onClick: (event: MouseEvent<HTMLElement>) => {
      if ((event.target as HTMLElement).closest("button, input, select, textarea, label")) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      if (window.getSelection()?.toString()) return;
      event.preventDefault();
      setOpened(id);
    },
  });
  /** A figure filters the list to its stage; choosing it again goes back to every open referral. */
  const pick = (f: Filter) => ({
    selected: filter === f,
    onSelect: () => setFilter(filter === f ? "open" : f),
  });
  const all = data?.referrals ?? [];
  const count = (f: Filter) => all.filter(filters[f]).length;
  const rows = all
    .filter(filters[filter])
    .filter((r) =>
      `${r.reference} ${r.name} ${r.suburb} ${r.supports.join(" ")}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );

  return (
    <>
      {!embedded && (
        <PageHeader
          eyebrow="Live care"
          title="Referrals and intake"
          description="Every referral moves through the completeness check, intake review, clinical triage and funding before matching. Nothing is re-entered: accepting one creates the patient and their service requests."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <LiveBadge />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(`${window.location.origin}/refer`);
                  setCopied(true);
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface px-3 text-small font-semibold text-ink-900 hover:bg-canvas"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                {copied ? "Link copied" : "Copy public form link"}
              </button>
              <ButtonLink href="/refer" target="_blank">
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Public form
              </ButtonLink>
              <ButtonLink href="/care?add=referral" variant="primary">
                <Plus className="size-4" aria-hidden="true" />
                Enter a referral
              </ButtonLink>
            </div>
          }
        />
      )}

      <MetricBand
        label="Referral figures"
        metrics={[
          {
            label: "Intake review",
            value: count("intake"),
            tone: "over",
            flagged: count("intake") > 0,
            caption: "Waiting for intake",
            ...pick("intake"),
          },
          {
            label: "Needs information",
            value: count("info"),
            caption: "Waiting on the submitter",
            ...pick("info"),
          },
          {
            label: "Clinical triage",
            value: count("triage"),
            tone: "monitor",
            flagged: count("triage") > 0,
            caption: "Clinical Lead decision",
            ...pick("triage"),
          },
          {
            label: "Funding review",
            value: count("funding"),
            caption: "Funding, agreement, consent",
            ...pick("funding"),
          },
          { label: "Waitlisted", value: count("waitlist"), ...pick("waitlist") },
          {
            label: "Accepted",
            value: all.filter((r) => r.status === "Accepted").length,
            caption: "Now service requests",
          },
        ]}
      />

      <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "open", label: `Open (${count("open")})` },
            { id: "intake", label: "Intake review" },
            { id: "info", label: "Needs information" },
            { id: "triage", label: "Clinical triage" },
            { id: "funding", label: "Funding" },
            { id: "waitlist", label: "Waitlist" },
            { id: "done", label: "Closed" },
          ]}
        />
        <label className="flex h-9 w-72 items-center gap-2 rounded-control border border-border bg-surface px-3 focus-within:shadow-focus">
          <Search className="size-4 text-ink-500" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search referrals"
            placeholder="Reference, name, suburb or support"
            className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
          />
        </label>
      </div>

      <TableFrame>
        {error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyNote title={all.length ? "No referrals here." : "No referrals yet."}>
            {all.length ? (
              "Try another filter or search."
            ) : (
              <Link href="/refer">Open the public referral form</Link>
            )}
          </EmptyNote>
        ) : (
          <table className="table-stack w-full text-left text-small md:min-w-240">
            <thead className="border-b border-border text-caption text-ink-500">
              <tr>
                <th className="px-4 py-3 font-medium">Referral</th>
                <th className="px-4 py-3 font-medium">Supports requested</th>
                <th className="px-4 py-3 font-medium">Funding</th>
                <th className="px-4 py-3 font-medium">Checks</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="w-10 px-2 py-3">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} {...openIntake(r.id)}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/care/referrals/${r.id}`}
                      className="font-semibold text-accent underline-offset-2 hover:underline"
                    >
                      {r.name}
                    </Link>
                    <span className="block text-caption text-ink-500">
                      <span className="font-mono">{r.reference}</span> · {r.suburb} ·{" "}
                      {r.submittedBy === "staff"
                        ? "entered by staff"
                        : r.submitterRole.toLowerCase()}
                    </span>
                  </td>
                  <td className="max-w-96 px-4 py-3">
                    <span className="flex flex-wrap gap-1.5">
                      {r.supports.slice(0, 3).map((x) => {
                        const [name, how] = x.split(" · ");
                        return (
                          <span
                            key={x}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-sunken py-0.5 pr-2.5 pl-1 text-caption"
                          >
                            <span className="grid size-5 flex-none place-items-center rounded-full bg-accent-tint text-accent">
                              <Stethoscope className="size-3" aria-hidden="true" />
                            </span>
                            <span className="truncate font-semibold text-ink-900">{name}</span>
                            {how && <span className="flex-none text-ink-500">{how}</span>}
                          </span>
                        );
                      })}
                      {r.supports.length > 3 && (
                        <span className="inline-flex items-center rounded-full bg-accent-tint px-2.5 py-0.5 text-caption font-semibold text-accent">
                          +{r.supports.length - 3} more
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <FundingBadge funding={r.funding} />
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1.5">
                      {r.risk && (
                        <Tag tone="over">
                          <AlertTriangle className="size-3" aria-hidden="true" /> Risk review
                        </Tag>
                      )}
                      {r.duplicates > 0 && (
                        <Tag tone="monitor">
                          <Users className="size-3" aria-hidden="true" /> Possible duplicate
                        </Tag>
                      )}
                      {r.gaps > 0 && (
                        <Tag tone="watch">
                          <FileQuestion className="size-3" aria-hidden="true" /> {r.gaps} to confirm
                        </Tag>
                      )}
                      {!r.risk && !r.duplicates && !r.gaps && (
                        <Tag tone="healthy">
                          <CircleCheck className="size-3" aria-hidden="true" /> Complete
                        </Tag>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-700">
                    {r.owner ?? <span className="text-ink-500">Unassigned</span>}
                  </td>
                  <td className="px-4 py-3 text-ink-700">{relativeTime(r.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <ReferralStatusTag status={r.status} />
                  </td>
                  <td className="px-2 py-3 text-ink-500">
                    <ChevronRight className="row-link-chevron size-4" aria-hidden="true" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableFrame>
      {opened && (
        <Sheet
          title="Referral intake"
          description="Check the details, make the clinical and funding decisions, and accept. Nothing is applied until you accept."
          size="lg"
          fluid
          onClose={() => {
            setOpened(null);
            reload();
          }}
        >
          <ReferralIntake id={opened} onDone={reload} />
        </Sheet>
      )}
    </>
  );
}

/** The funding source as a coloured badge: one colour per kind of payer. */
function FundingBadge({ funding }: { funding: string }) {
  const f = funding.toLowerCase();
  const look = /ndis/.test(f)
    ? "bg-kind-blue/12 text-kind-blue"
    : /aged|home care|support at home/.test(f)
      ? "bg-kind-teal/12 text-kind-teal"
      : /medicare|dva|insur|work/.test(f)
        ? "bg-kind-violet/12 text-kind-violet"
        : /private|self/.test(f)
          ? "bg-kind-orange/12 text-kind-orange"
          : "bg-sunken text-ink-700";
  const Icon = /ndis|aged|medicare|dva/.test(f) ? Landmark : Wallet;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-semibold whitespace-nowrap ${look}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {funding || "Not given"}
    </span>
  );
}
