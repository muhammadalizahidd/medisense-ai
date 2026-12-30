"use client";

import {
  BadgeCheck,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  Download,
  FilePlus2,
  FileText,
  History,
  ListTree,
  Loader2,
  PenLine,
  Search,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page";
import { inputClass } from "@/components/ui/sheet";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import {
  audienceLabels,
  policyAudiences,
  type GuidanceAnswer,
  type PolicyAudience,
  type PolicyStatus,
  type PolicyVersionDto,
} from "@/lib/ask/policies";
import { SortTh, useSort } from "@/components/ui/sort";
import { cn } from "@/lib/cn";
import { fits, toggled } from "@/lib/filters";
import { api, ApiError, useResource } from "@/lib/live/client";
import { EmptyNote, ErrorNote, Skeleton } from "@/features/live/bits";
import { TextArea, TextField } from "@/features/live/form-bits";
import { DictateButton } from "./dictate-button";

type Library = { canManage: boolean; versions: PolicyVersionDto[] };

const statusTone: Record<PolicyStatus, TagTone> = {
  approved: "healthy",
  draft: "watch",
  superseded: "neutral",
  retired: "neutral",
};
const statusLabel: Record<PolicyStatus, string> = {
  approved: "Approved",
  draft: "Draft",
  superseded: "Superseded",
  retired: "Retired",
};

const day = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Australia/Brisbane",
      }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+10:00` : iso))
    : "";

/**
 * The policy library (spec §5): the approved, versioned documents Ask Medisense quotes. Only an
 * approved version in effect for the reader is ever searched; drafts and old versions are kept
 * for the record but never used to answer.
 */
export function PolicyLibrary() {
  const r = useResource<Library>("/api/care/policies");
  const params = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(params.get("version"));
  const [adding, setAdding] = useState<{ revise: PolicyVersionDto | null } | null>(null);
  const [filter, setFilter] = useState<PolicyStatus[]>([]);
  const sort = useSort();

  const policies = useMemo(() => {
    const byPolicy = new Map<string, PolicyVersionDto[]>();
    for (const v of r.data?.versions ?? []) {
      const list = byPolicy.get(v.policyId) ?? [];
      list.push(v);
      byPolicy.set(v.policyId, list);
    }
    return [...byPolicy.values()].map((vs) => {
      const sorted = [...vs].sort((a, b) => b.version - a.version);
      const current = sorted.find((v) => v.status === "approved") ?? sorted[0]!;
      return { current, versions: sorted, draft: sorted.find((v) => v.status === "draft") };
    });
  }, [r.data]);

  if (r.error && !r.data) return <ErrorNote message={r.error} onRetry={r.reload} />;
  if (!r.data) return <Skeleton className="h-[640px]" />;
  const { canManage, versions } = r.data;
  const open = versions.find((v) => v.id === openId) ?? null;
  const shown = sort.apply(
    policies.filter((p) => p.versions.some((v) => fits(filter, v.status))),
    {
      Policy: (p) => p.current.title,
      Version: (p) => p.current.version,
      Status: (p) => statusLabel[p.current.status],
      Sections: (p) => p.current.sections,
    },
  );
  const count = (s: PolicyStatus) => versions.filter((v) => v.status === s).length;

  return (
    <>
      <PageHeader
        eyebrow="Ask Medisense"
        title="Policies"
        description="The approved policies Ask Medisense quotes, with versions and effective dates."
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setAdding({ revise: null })}>
              <FilePlus2 className="size-4" aria-hidden="true" /> Add policy
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(
          [
            ["In effect", versions.filter((v) => v.inEffect).length, ShieldCheck, "healthy"],
            ["Drafts to approve", count("draft"), FileText, "watch"],
            ["Superseded versions", count("superseded"), BookMarked, "neutral"],
            [
              "Sections indexed",
              versions.filter((v) => v.inEffect).reduce((s, v) => s + v.sections, 0),
              Search,
              "available",
            ],
          ] as const
        ).map(([label, value, Icon, tone]) => (
          <div
            key={label}
            className="flex items-center gap-4 rounded-card border border-border bg-surface px-5 py-4"
          >
            <span
              className={cn(
                "flex size-11 flex-none items-center justify-center rounded-control",
                tone === "healthy" && "bg-healthy-bg text-healthy",
                tone === "watch" && "bg-watch-bg text-watch",
                tone === "neutral" && "bg-sunken text-ink-700",
                tone === "available" && "bg-available-bg text-available",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block label-caps text-ink-500">{label}</span>
              <span className="block text-h2 leading-tight font-semibold text-ink-900 tabular-nums">
                {value}
              </span>
            </span>
          </div>
        ))}
      </div>

      <TryLibrary />

      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <h2 className="text-section font-semibold text-ink-900">Policies</h2>
          <div role="group" aria-label="Status" className="flex flex-wrap gap-1">
            {(["all", "approved", "draft", "superseded", "retired"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === "all" ? !filter.length : filter.includes(s)}
                onClick={() => setFilter((x) => (s === "all" ? [] : toggled(x, s)))}
                className={cn(
                  "h-8 cursor-pointer rounded-full border px-3 text-caption font-semibold transition-colors",
                  (s === "all" ? !filter.length : filter.includes(s))
                    ? "border-accent-fill bg-accent-tint text-accent"
                    : "border-border text-ink-700 hover:border-accent-fill",
                )}
              >
                {s === "all" ? "All" : statusLabel[s]}
              </button>
            ))}
          </div>
        </header>
        {shown.length === 0 ? (
          <div className="p-5">
            <EmptyNote title="No policies here yet">
              {canManage ? "Add a policy to start the library." : "Ask a Clinical Lead to add one."}
            </EmptyNote>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-small">
              <thead className="bg-sunken">
                <tr>
                  {[
                    "Policy",
                    "Version",
                    "Status",
                    "For",
                    "In effect",
                    "Sections",
                    "Approved",
                    "",
                  ].map((h) =>
                    ["Policy", "Version", "Status", "Sections"].includes(h) ? (
                      <SortTh
                        key={h}
                        sort={sort}
                        id={h}
                        className="px-4 py-2.5 label-caps text-ink-500"
                      >
                        {h}
                      </SortTh>
                    ) : (
                      <th key={h} className="px-4 py-2.5 label-caps text-ink-500">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map(({ current: v, draft }) => (
                  <tr
                    key={v.policyId}
                    onClick={() => setOpenId(v.id)}
                    className="cursor-pointer border-t border-border transition-colors hover:bg-canvas"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setOpenId(v.id)}
                        className="cursor-pointer text-left font-semibold text-ink-900 hover:text-accent"
                      >
                        {v.title}
                      </button>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-caption text-ink-500">
                        {v.category}
                        {v.sample && <Tag tone="outline">Sample</Tag>}
                        {draft && draft.id !== v.id && (
                          <Tag tone="watch">v{draft.version} draft</Tag>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-caption">v{v.version}</td>
                    <td className="px-4 py-3">
                      <Tag tone={statusTone[v.status]}>{statusLabel[v.status]}</Tag>
                    </td>
                    <td className="px-4 py-3 text-caption text-ink-700">
                      {v.audience.map((a) => audienceLabels[a]).join(", ")}
                    </td>
                    <td className="px-4 py-3 text-caption text-ink-700">
                      {v.inEffect ? (
                        <span className="inline-flex items-center gap-1 text-healthy">
                          <CheckCircle2 className="size-3.5" aria-hidden="true" /> Since{" "}
                          {day(v.effectiveFrom)}
                        </span>
                      ) : (
                        `From ${day(v.effectiveFrom)}${v.effectiveTo ? ` to ${day(v.effectiveTo)}` : ""}`
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{v.sections}</td>
                    <td className="px-4 py-3 text-caption text-ink-700">
                      {v.approvedBy ? `${v.approvedBy}, ${day(v.approvedAt ?? "")}` : "Not yet"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={`/api/care/policies/${v.id}/pdf`}
                        download
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Download ${v.title} as PDF`}
                        title="Download PDF"
                        className={PDF_BUTTON}
                      >
                        <Download className="size-3.5" aria-hidden="true" /> PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {open && (
        <PolicyDialog
          v={open}
          history={versions.filter((x) => x.policyId === open.policyId)}
          canManage={canManage}
          onPick={setOpenId}
          onClose={() => setOpenId(null)}
          onRevise={() => {
            setAdding({ revise: open });
            setOpenId(null);
          }}
          onChanged={r.reload}
        />
      )}
      {adding && (
        <PolicyForm
          revise={adding.revise}
          onClose={() => setAdding(null)}
          onSaved={(id) => {
            setAdding(null);
            r.reload();
            setOpenId(id);
          }}
        />
      )}
    </>
  );
}

/** Try a question against the library exactly as Ask Medisense would answer it. */
/** Downloads stand out in the accent tint, and fill on hover, so they read as an action. */
const PDF_BUTTON =
  "inline-flex h-8 items-center gap-1.5 rounded-control border border-accent-fill/30 bg-accent-tint px-2.5 text-caption font-semibold text-accent transition-colors duration-140 hover:border-accent-fill hover:bg-accent-fill hover:text-on-accent hover:no-underline active:scale-[0.98]";

function TryLibrary() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [g, setG] = useState<GuidanceAnswer | null>(null);
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <h2 className="text-section font-semibold text-ink-900">Test a question</h2>
      <p className="mt-0.5 text-small text-ink-500">
        See which approved sections Ask Medisense would quote, before anyone relies on them.
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (q.trim().length < 2) return;
          setBusy(true);
          try {
            const out = await api<{ guidance: GuidanceAnswer }>("/api/care/policies", {
              body: { type: "search", query: q },
            });
            setG(out.guidance);
          } catch (err) {
            toast(err instanceof ApiError ? err.message : "Couldn't search the library.", {
              tone: "error",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. How long do we wait if a patient doesn't answer the door?"
          aria-label="Question"
          className={inputClass}
        />
        <DictateButton value={q} onChange={setQ} />
        <Button type="submit" variant="primary" loading={busy}>
          <Search className="size-4" aria-hidden="true" /> Search
        </Button>
      </form>
      {g && (
        <div className="mt-4 flex flex-col gap-3">
          <p
            className={cn(
              "rounded-control px-3 py-2 text-small",
              g.found ? "bg-sunken text-ink-900" : "border border-watch bg-watch-bg text-ink-900",
            )}
          >
            {g.answer}
          </p>
          {g.citations.map((c, i) => (
            <div
              key={`${c.versionId}-${c.section}`}
              className="rounded-control border border-border px-3 py-2"
            >
              <p className="text-small font-semibold text-ink-900">
                [{i + 1}] {c.title} · v{c.version} · {c.section}
              </p>
              <p className="mt-1 text-caption text-ink-500">Matched: {c.matched.join(", ")}</p>
              <p className="mt-1 line-clamp-3 text-caption whitespace-pre-line text-ink-700">
                {c.excerpt}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PolicyDialog({
  v,
  history,
  canManage,
  onPick,
  onClose,
  onRevise,
  onChanged,
}: {
  v: PolicyVersionDto;
  history: PolicyVersionDto[];
  canManage: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
  onRevise: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [retiring, setRetiring] = useState(false);
  const [reason, setReason] = useState("");
  async function act(body: unknown, done: string) {
    setBusy(true);
    try {
      await api("/api/care/policies", { body });
      toast(done);
      onChanged();
      setRetiring(false);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't work.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  const hasDraft = history.some((h) => h.status === "draft");
  return (
    <Dialog
      title={v.title}
      description={`${v.category} · version ${v.version}`}
      meta={
        <>
          <Tag tone={statusTone[v.status]}>{statusLabel[v.status]}</Tag>
          {v.sample && <Tag tone="outline">Sample</Tag>}
        </>
      }
      onRequestClose={onClose}
      actions={
        <a
          href={`/api/care/policies/${v.id}/pdf`}
          download
          className={cn(PDF_BUTTON, "h-9 px-3 text-small")}
        >
          <Download className="size-4" aria-hidden="true" /> Download PDF
        </a>
      }
      footer={
        canManage && (
          <>
            <span className="text-caption text-ink-500">
              {v.status === "draft"
                ? "Approving makes this the version Ask Medisense quotes; the old one is kept as superseded."
                : "Changes are made as a new version, approved by someone other than its author."}
            </span>
            <span className="flex flex-wrap gap-2">
              {v.status !== "retired" && (
                <Button variant="danger" onClick={() => setRetiring(true)} disabled={busy}>
                  Retire
                </Button>
              )}
              {v.status === "approved" && !hasDraft && (
                <Button onClick={onRevise} disabled={busy}>
                  New version
                </Button>
              )}
              {v.status === "draft" && (
                <Button
                  variant="primary"
                  loading={busy}
                  onClick={() => act({ type: "approve", versionId: v.id }, "Policy approved")}
                >
                  Approve v{v.version}
                </Button>
              )}
            </span>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <ul className="flex flex-wrap gap-2" aria-label="Policy details">
          {(
            [
              [Users, "For", v.audience.map((a) => audienceLabels[a]).join(", ")],
              [
                CalendarDays,
                "Effective",
                `${day(v.effectiveFrom)}${v.effectiveTo ? ` to ${day(v.effectiveTo)}` : " onwards"}`,
              ],
              [ListTree, "Sections", String(v.sections)],
              [PenLine, "Added by", `${v.createdBy}, ${day(v.createdAt)}`],
              [
                BadgeCheck,
                "Approved",
                v.approvedBy ? `${v.approvedBy}, ${day(v.approvedAt ?? "")}` : "Not yet",
              ],
              ...(v.changeNote ? ([[History, "Change", v.changeNote]] as const) : []),
            ] as const
          ).map(([Icon, k, val]) => (
            <li
              key={k}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-caption"
            >
              <Icon className="size-3.5 flex-none text-ink-500" aria-hidden="true" />
              <span className="font-semibold text-ink-500">{k}</span>
              <span className="truncate font-medium text-ink-900">{val}</span>
            </li>
          ))}
          {history.length > 1 &&
            [...history]
              .sort((a, b) => b.version - a.version)
              .map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    aria-pressed={h.id === v.id}
                    onClick={() => onPick(h.id)}
                    title={`Version ${h.version}: ${statusLabel[h.status]}`}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-caption transition-colors duration-(--duration-fast)",
                      h.id === v.id
                        ? "border-accent-fill bg-accent-tint text-accent"
                        : "border-border-strong bg-surface text-ink-700 hover:bg-sunken",
                    )}
                  >
                    <span className="font-mono font-semibold">v{h.version}</span>
                    <span>{statusLabel[h.status]}</span>
                  </button>
                </li>
              ))}
        </ul>
        {retiring && (
          <div className="flex flex-wrap items-end gap-3 rounded-card border border-over bg-over-bg p-4">
            <div className="min-w-60 flex-1">
              <TextField label="Why is it retired?" value={reason} onChange={setReason} required />
            </div>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => setRetiring(false)}>
                Keep it
              </Button>
              <Button
                size="sm"
                variant="danger-solid"
                loading={busy}
                disabled={reason.trim().length < 3}
                onClick={() => act({ type: "retire", versionId: v.id, reason }, "Policy retired")}
              >
                Retire v{v.version}
              </Button>
            </span>
          </div>
        )}
        <article className="min-w-0 rounded-card border border-border bg-surface p-6 text-small leading-relaxed whitespace-pre-line text-ink-900">
          {v.body}
        </article>
      </div>
    </Dialog>
  );
}

function PolicyForm({
  revise,
  onClose,
  onSaved,
}: {
  revise: PolicyVersionDto | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [title, setTitle] = useState(revise?.title ?? "");
  const [category, setCategory] = useState(revise?.category ?? "");
  const [audience, setAudience] = useState<PolicyAudience[]>(revise?.audience ?? ["all-staff"]);
  const [from, setFrom] = useState(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date()),
  );
  const [to, setTo] = useState("");
  const [body, setBody] = useState(revise?.body ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      title={revise ? `New version of ${revise.title}` : "Add a policy"}
      description="It's saved as a draft. Ask Medisense only quotes it after someone approves it."
      onRequestClose={onClose}
      footer={
        <>
          <span className="text-caption text-over">{error}</span>
          <span className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  const policy = {
                    title,
                    category: category || "General",
                    audience,
                    effectiveFrom: from,
                    effectiveTo: to,
                    body,
                    changeNote: note,
                  };
                  const out = await api<{ version: PolicyVersionDto }>("/api/care/policies", {
                    body: revise
                      ? { type: "revise", policyId: revise.policyId, policy }
                      : { type: "create", policy },
                  });
                  toast("Saved as a draft");
                  onSaved(out.version.id);
                } catch (e) {
                  setError(e instanceof ApiError ? e.message : "Couldn't save the policy.");
                  setBusy(false);
                }
              }}
            >
              Save draft
            </Button>
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Title" value={title} onChange={setTitle} required />
          <TextField
            label="Category"
            value={category}
            onChange={setCategory}
            placeholder="e.g. Scheduling, Clinical governance"
          />
          <TextField label="In effect from" type="date" value={from} onChange={setFrom} required />
          <TextField
            label="In effect until"
            type="date"
            value={to}
            onChange={setTo}
            hint="Leave empty if it has no end date."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-semibold text-ink-700">Who it is for</span>
          <div className="flex flex-wrap gap-1.5">
            {policyAudiences.map((a) => {
              const on = audience.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setAudience(on ? audience.filter((x) => x !== a) : [...audience, a])
                  }
                  className={cn(
                    "h-9 cursor-pointer rounded-full border px-3.5 text-small transition-colors",
                    on
                      ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                      : "border-border-strong bg-surface text-ink-900 hover:border-accent",
                  )}
                >
                  {audienceLabels[a]}
                </button>
              );
            })}
          </div>
        </div>
        <PolicyUpload
          onRead={(r) => {
            setBody(r.text);
            if (!title.trim()) setTitle(r.title);
          }}
        />
        {/* Dictation sits on the label's line, so it is seen before the long text box. */}
        <div className="relative">
          <TextArea
            label="Policy text"
            value={body}
            onChange={setBody}
            rows={14}
            maxLength={60000}
            assist={false}
            required
            hint="Upload a file above, paste or dictate the policy. Check the text before saving. Headings (lines starting with #, or numbered headings) become the sections Ask Medisense cites."
          />
          <div className="absolute top-0 right-0 -translate-y-1.5">
            <DictateButton value={body} onChange={setBody} size="sm" />
          </div>
        </div>
        {revise && (
          <TextField label="What changed" value={note} onChange={setNote} required={false} />
        )}
      </div>
    </Dialog>
  );
}

/**
 * Reads a PDF, Word or text file into the policy text box. The file itself isn't kept: the text
 * is what gets saved, after the person has checked it.
 */
function PolicyUpload({ onRead }: { onRead: (r: { text: string; title: string }) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "reading"; name: string }
    | { kind: "done"; name: string; note: string }
  >({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function read(file: File) {
    setError(null);
    setState({ kind: "reading", name: file.name });
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/care/policies/extract", { method: "POST", body: form });
      const out = (await res.json()) as {
        text?: string;
        title?: string;
        truncated?: boolean;
        error?: string;
      };
      if (!res.ok || !out.text) throw new Error(out.error ?? "That file couldn't be read.");
      onRead({ text: out.text, title: out.title ?? "" });
      const sections = (out.text.match(/^#{1,3}\s/gm) ?? []).length;
      setState({
        kind: "done",
        name: file.name,
        note: `${sections ? `${sections} section${sections === 1 ? "" : "s"} found. ` : ""}${
          out.truncated ? "Only the first 60,000 characters were kept. " : ""
        }Check the text below before saving.`,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That file couldn't be read.");
      setState({ kind: "idle" });
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">Upload a policy file</span>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) void read(f);
        }}
        className={cn(
          "flex flex-wrap items-center gap-4 rounded-card border border-dashed px-4 py-3.5 transition-colors duration-(--duration-fast)",
          over ? "border-accent-fill bg-accent-tint" : "border-border-strong bg-surface",
        )}
      >
        <span className="flex size-11 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
          {state.kind === "reading" ? (
            <Loader2
              className="size-5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : state.kind === "done" ? (
            <CheckCircle2 className="size-5" aria-hidden="true" />
          ) : (
            <Upload className="size-5" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1" role="status" aria-live="polite">
          {state.kind === "idle" ? (
            <>
              <span className="block text-small font-semibold text-ink-900">
                Drop a file here, or choose one
              </span>
              <span className="block text-caption text-ink-500">
                PDF, Word (.docx) or text, up to 10 MB. The text fills in below.
              </span>
            </>
          ) : (
            <>
              <span className="block truncate text-small font-semibold text-ink-900">
                {state.name}
              </span>
              <span className="block text-caption text-ink-500">
                {state.kind === "reading" ? "Reading the file…" : state.note}
              </span>
            </>
          )}
          {error && <span className="mt-0.5 block text-caption text-over">{error}</span>}
        </span>
        <Button
          size="sm"
          disabled={state.kind === "reading"}
          onClick={() => input.current?.click()}
        >
          <Upload className="size-4" aria-hidden="true" />
          {state.kind === "done" ? "Replace file" : "Choose file"}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void read(f);
          }}
        />
      </div>
    </div>
  );
}
