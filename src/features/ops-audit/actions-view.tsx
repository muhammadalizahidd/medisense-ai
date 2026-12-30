"use client";

import { ArrowRight, CheckCheck, CheckCircle2, ClipboardCheck, ShieldX } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SearchField } from "@/components/ui/search-field";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { Switch } from "@/components/ui/switch";
import { TablePager, usePaged } from "@/components/ui/table-pager";
import { cn } from "@/lib/cn";
import {
  AREAS,
  changeLabel,
  type AreaId,
  type Change,
  type DailyReport,
  type ReportFinding,
  type Severity,
} from "@/lib/ops-audit/daily";
import { EmptyNote } from "@/features/live/bits";
import { AreaChip, Card, ChangeBadge, DueText, PriorityBadge, fmtDay } from "./bits";
import { FindingDialog } from "./finding-dialog";

const sevRank = { high: 0, medium: 1, low: 2 } as const;
const CHANGES: Change[] = ["new", "worse", "still-open", "better", "unverified", "resolved"];

export function ActionsView({
  report: r,
  owners,
  onReload,
}: {
  report: DailyReport;
  owners: { teams: string[]; people: string[] };
  onReload: () => void;
}) {
  const params = useSearchParams();
  const [sev, setSev] = useState<Severity[]>([]);
  const [area, setArea] = useState<AreaId[]>([]);
  const [change, setChange] = useState<Change[]>([]);
  const [owner, setOwner] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [handled, setHandled] = useState(false);
  const [open, setOpen] = useState<ReportFinding | null>(null);

  // Links from the summary arrive with ?area= or ?change= already chosen.
  useEffect(() => {
    const a = params.get("area");
    const c = params.get("change");
    /* eslint-disable react-hooks/set-state-in-effect -- read the address once after mount */
    if (a && AREAS.some((x) => x.id === a)) setArea([a as AreaId]);
    if (c && CHANGES.includes(c as Change)) {
      setChange([c as Change]);
      if (c === "resolved") setHandled(true);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, []);

  // Fixed items are kept apart from the open ones, so choosing Resolved adds them in.
  const fixed = change.includes("resolved");
  const onlyFixed = fixed && change.length === 1;
  const all = onlyFixed ? r.fixed : fixed ? [...r.findings, ...r.fixed] : r.findings;
  const isFixed = (f: ReportFinding) => fixed && r.fixed.includes(f);
  const q = query.trim().toLowerCase();
  const isHandled = (f: ReportFinding) =>
    f.action?.state === "override" || f.action?.state === "acknowledged";
  const rows = all
    .filter(
      (f) =>
        fits(sev, f.severity) &&
        fits(area, f.area) &&
        (isFixed(f) || fits(change, f.change)) &&
        fits(owner, f.owner) &&
        (handled || isFixed(f) || !isHandled(f)) &&
        (!q || `${f.subject} ${f.detail} ${f.owner} ${f.checkName}`.toLowerCase().includes(q)),
    )
    .sort(
      (a, b) =>
        sevRank[a.severity] - sevRank[b.severity] ||
        new Date(a.due).getTime() - new Date(b.due).getTime(),
    );
  const paged = usePaged(rows, 25);
  const ownersHere = [...new Set(r.findings.map((f) => f.owner))].sort();
  const count = (s: Severity) =>
    r.findings.filter((f) => f.severity === s && (handled || !isHandled(f))).length;
  const handledCount = r.findings.filter(isHandled).length;
  const reset = () => {
    setSev([]);
    setArea([]);
    setChange([]);
    setOwner([]);
    setQuery("");
    paged.reset();
  };
  const filtered = sev.length || area.length || change.length || owner.length || q;

  return (
    <>
      <Card
        title={onlyFixed ? "Fixed since the last report" : "Everything to follow up"}
        hint={`${rows.length} shown · most urgent first, then by due date`}
        icon={ClipboardCheck}
        tone="bg-over-bg text-over"
        flush
        action={
          <SearchField
            label="Search the to-do list"
            placeholder="Search patient, therapist or rule"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              paged.reset();
            }}
            className="w-72"
          />
        }
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-sunken px-5 py-3">
          <MultiSelect
            aria-label="Priority"
            value={sev}
            onChange={(v) => {
              setSev(v);
              paged.reset();
            }}
            className="w-48"
          >
            <option value="">Any priority</option>
            <option value="high">{`Urgent (${count("high")})`}</option>
            <option value="medium">{`Soon (${count("medium")})`}</option>
            <option value="low">{`When you can (${count("low")})`}</option>
          </MultiSelect>
          <MultiSelect
            aria-label="Area"
            value={area}
            onChange={(v) => {
              setArea(v);
              paged.reset();
            }}
            className="w-52"
          >
            <option value="">Every area</option>
            {AREAS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </MultiSelect>
          <MultiSelect
            aria-label="Change since the last report"
            value={change}
            onChange={(v) => {
              setChange(v);
              paged.reset();
            }}
            className="w-48"
          >
            <option value="">Any change</option>
            {CHANGES.map((c) => (
              <option key={c} value={c}>
                {changeLabel[c]}
              </option>
            ))}
          </MultiSelect>
          <MultiSelect
            aria-label="Owner"
            value={owner}
            onChange={(v) => {
              setOwner(v);
              paged.reset();
            }}
            className="w-48"
          >
            <option value="">Every owner</option>
            {ownersHere.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </MultiSelect>
          <span className="flex items-center gap-2 text-small text-ink-700">
            <Switch
              on={handled}
              label="Show handled items"
              onToggle={() => setHandled((v) => !v)}
            />
            Show handled ({handledCount})
          </span>
          {!!filtered && (
            <button
              type="button"
              onClick={reset}
              className="cursor-pointer text-small font-semibold text-accent hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyNote title={filtered ? "Nothing matches these filters" : "Nothing to follow up"}>
              {filtered ? "Try another filter, or clear them." : "Every check passed for this day."}
            </EmptyNote>
          </div>
        ) : (
          <>
            <div
              role="row"
              className="hidden grid-cols-[7.5rem_minmax(0,1fr)_12rem_10rem_10rem_8rem_1.25rem] items-center gap-3 border-b border-border bg-sunken px-5 py-2.5 lg:grid"
            >
              {[
                "Priority",
                "What needs doing",
                "Area",
                "Since last report",
                "Owner",
                "Due",
                "",
              ].map((h) => (
                <span key={h} role="columnheader" className="label-caps text-ink-500">
                  {h}
                </span>
              ))}
            </div>
            <ul className="divide-y divide-border">
              {paged.rows.map((f) => (
                <li key={f.key}>
                  <button
                    type="button"
                    onClick={() => setOpen(f)}
                    className={cn(
                      "group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-3 gap-y-2 px-5 py-3 text-left transition-colors duration-(--duration-fast) hover:bg-accent-tint lg:grid-cols-[7.5rem_minmax(0,1fr)_12rem_10rem_10rem_8rem_1.25rem]",
                      isHandled(f) && "opacity-70",
                    )}
                  >
                    <span className="col-span-2 lg:col-span-1">
                      <PriorityBadge severity={f.severity} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-small font-semibold text-ink-900 group-hover:text-accent">
                          {f.subject}
                        </span>
                        {f.action?.task && (
                          <span className="inline-flex h-5 flex-none items-center rounded-tag bg-healthy-bg px-1.5 font-mono text-caption font-semibold text-healthy">
                            {f.action.task.ref}
                          </span>
                        )}
                        {f.action?.state === "acknowledged" && (
                          <CheckCheck
                            className="size-4 flex-none text-kind-teal"
                            aria-label="Seen"
                          />
                        )}
                        {f.action?.state === "override" && (
                          <ShieldX
                            className="size-4 flex-none text-ink-500"
                            aria-label="No action needed"
                          />
                        )}
                      </span>
                      <span className="block truncate text-caption text-ink-500">
                        {f.checkName} · {f.detail}
                      </span>
                    </span>
                    <span className="hidden min-w-0 lg:block">
                      <AreaChip id={f.area} />
                    </span>
                    <span className="hidden lg:block">
                      <ChangeBadge change={isFixed(f) ? "resolved" : f.change} />
                    </span>
                    <span className="hidden truncate text-caption font-medium text-ink-900 lg:block">
                      {f.owner}
                    </span>
                    <span className="hidden lg:block">
                      {isFixed(f) ? (
                        <span className="inline-flex items-center gap-1 text-caption font-semibold text-healthy">
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />{" "}
                          {fmtDay(r.generatedAt)}
                        </span>
                      ) : (
                        <DueText iso={f.due} />
                      )}
                    </span>
                    <ArrowRight
                      className="size-4 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-border bg-sunken px-4 py-3">
              <TablePager {...paged.pager} noun="items" sizes={[25, 50, 100]} />
            </div>
          </>
        )}
      </Card>
      {open && (
        <FindingDialog
          reportId={r.id}
          day={r.day}
          finding={open}
          owners={owners}
          onClose={() => setOpen(null)}
          onChanged={onReload}
        />
      )}
    </>
  );
}
