"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileSignature,
  FileText,
  Lock,
  PencilLine,
  Target,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AiOnly, useAiEnabled } from "@/components/ai/ai-switch";
import { AiMark } from "@/components/ai/marks";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page";
import { inputClass } from "@/components/ui/sheet";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import {
  citedIds,
  reviewSectionKeys,
  reviewSectionLabels,
  type EvidenceItem,
  type ReviewOverviewDto,
  type ReviewSectionKey,
  type ReviewVersionDto,
} from "@/lib/ask/patient-review";
import { cn } from "@/lib/cn";
import { api, ApiError, useResource } from "@/lib/live/client";
import { EmptyNote, ErrorNote, Skeleton } from "@/features/live/bits";

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/** A Brisbane day ("2026-09-17") as people read it: "17 Sept 2026". */
const showDay = (d: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${d}T12:00:00+10:00`));

const statusTone: Record<ReviewVersionDto["status"], TagTone> = {
  draft: "watch",
  signed: "healthy",
  superseded: "neutral",
};
const statusLabel: Record<ReviewVersionDto["status"], string> = {
  draft: "Draft",
  signed: "Signed",
  superseded: "Superseded",
};
const kindLabel: Record<EvidenceItem["kind"], string> = {
  assessment: "Assessment",
  goal: "Goal",
  session: "Session note",
  attendance: "Attendance",
  precaution: "Precaution",
  plan: "Plan",
};

/**
 * Patient AI Review (OT pilot): the evidence packet on the right, the review on the left. AI
 * writes a first draft from the evidence only, citing it; the therapist edits and signs. A signed
 * version is locked; changes are a new version with a reason.
 */
export function PatientReview({ clientId }: { clientId: string }) {
  const [need, setNeed] = useState<string | null>(null);
  const url = `/api/patient-review/${clientId}${need ? `?need=${need}` : ""}`;
  const r = useResource<ReviewOverviewDto>(url);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editState, setEditState] = useState<{
    key: string;
    s: Record<ReviewSectionKey, string>;
  } | null>(null);
  const [signing, setSigning] = useState(false);
  const [amending, setAmending] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const ai = useAiEnabled();

  const d = r.data;
  const current = d?.versions.find((v) => v.id === pickedId) ?? d?.versions[0] ?? null;
  // Edits belong to one saved version of the draft; a new version or a save starts fresh.
  const curKey = current ? `${current.id}|${current.updatedAt}` : "";
  const edit =
    current?.status === "draft"
      ? editState?.key === curKey
        ? editState.s
        : current.sections
      : null;
  const setEdit = (next: Record<ReviewSectionKey, string>) =>
    setEditState({ key: curKey, s: next });

  if (r.error && !d) return <ErrorNote message={r.error} onRetry={r.reload} />;
  if (!d) return <Skeleton className="h-[720px]" />;

  async function act(label: string, body: unknown, done: string) {
    setBusy(label);
    try {
      const out = await api<{ version: ReviewVersionDto }>(`/api/patient-review/${clientId}`, {
        body,
      });
      toast(done);
      setPickedId(out.version.id);
      r.reload();
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't work.", { tone: "error" });
      return false;
    } finally {
      setBusy(null);
    }
  }

  const back = (
    <ButtonLink size="sm" variant="ghost" href={`/therapist/patients/${clientId}`}>
      <ArrowLeft className="size-3.5" aria-hidden="true" /> Patient
    </ButtonLink>
  );

  if (!d.pilot || !d.evidence)
    return (
      <>
        <PageHeader eyebrow="AI review" leading={back} title="Progress review" />
        <EmptyNote title="Not part of the pilot">{d.pilotNote}</EmptyNote>
      </>
    );

  const e = d.evidence;
  const editable = d.canWrite && current?.status === "draft" && edit !== null;
  const dirty = editable && JSON.stringify(edit) !== JSON.stringify(current.sections);
  const hasDraft = d.versions.some((v) => v.status === "draft");
  const evidenceIds = new Set(e.items.map((i) => i.id));
  const textNow = edit
    ? Object.values(edit).join("\n")
    : current
      ? Object.values(current.sections).join("\n")
      : "";
  const unknown = citedIds(textNow).filter(
    (id) => !(current?.evidence.items.some((i) => i.id === id) ?? evidenceIds.has(id)),
  );
  const shownEvidence = current?.evidence ?? e;

  return (
    <>
      <PageHeader
        eyebrow="AI review"
        leading={back}
        title={`Progress review · ${e.patient.name}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{e.service.support}</span>
            <span className="font-mono text-caption">{e.patient.mrn}</span>
            {current && (
              <Tag
                tone={statusTone[current.status]}
              >{`v${current.version} ${statusLabel[current.status]}`}</Tag>
            )}
          </span>
        }
        actions={
          current && (
            <a
              href={`/api/patient-review/${clientId}/${current.id}/pdf`}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary" })}
            >
              <Download className="size-4" aria-hidden="true" /> PDF
            </a>
          )
        }
      />

      {d.services.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {d.services.map((s) => (
            <button
              key={s.needId}
              type="button"
              aria-pressed={d.needId === s.needId}
              onClick={() => {
                setNeed(s.needId);
                setPickedId(null);
              }}
              className={cn(
                "h-9 cursor-pointer rounded-full border px-3.5 text-small font-semibold",
                d.needId === s.needId
                  ? "border-accent-fill bg-accent-tint text-accent"
                  : "border-border text-ink-700",
              )}
            >
              {s.support}
            </button>
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 rounded-card border border-border bg-surface px-4 py-3 text-small text-ink-700">
        <FileText className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
        {d.pilotNote} Evidence covers {showDay(e.period.from)} to {showDay(e.period.to)}.
      </p>

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {!current ? (
            <section className="rounded-card p-6 surface-draft">
              <h2 className="text-section font-semibold text-ink-900">No review yet</h2>
              <p className="mt-1 text-small text-ink-700">
                {d.canWrite
                  ? ai
                    ? "AI writes a first draft from the evidence on the right, citing each item. You check every line, edit and sign."
                    : "Start a review and write it from the evidence on the right."
                  : "The treating therapist writes and signs this review."}
              </p>
              {d.canWrite && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <AiOnly>
                    <Button
                      variant="primary"
                      loading={busy === "draft"}
                      onClick={() =>
                        act(
                          "draft",
                          { type: "draft", needId: d.needId },
                          "Draft written. Check every line before signing.",
                        )
                      }
                    >
                      <PencilLine className="size-4" aria-hidden="true" /> Draft with AI
                    </Button>
                  </AiOnly>
                  <Button
                    variant={ai ? "secondary" : "primary"}
                    loading={busy === "blank"}
                    onClick={() =>
                      act("blank", { type: "blank", needId: d.needId }, "Blank review started")
                    }
                  >
                    Write it myself
                  </Button>
                </div>
              )}
            </section>
          ) : (
            <section
              className={cn(
                "rounded-card p-5",
                current.status === "draft" && current.aiDrafted
                  ? "surface-draft"
                  : "border border-border bg-surface",
              )}
            >
              {current.status === "draft" && current.aiDrafted && (
                <AiMark source={`From ${current.evidence.items.length} evidence items`}>
                  AI draft · check every line, then sign
                </AiMark>
              )}
              {current.amendReason && (
                <p className="mt-2 text-caption text-ink-500">
                  Amendment of v{current.version - 1}: {current.amendReason}
                </p>
              )}
              <div className="mt-3 flex flex-col gap-5">
                {reviewSectionKeys.map((k) => (
                  <div key={k}>
                    <h3 className="text-section font-semibold text-ink-900">
                      {reviewSectionLabels[k]}
                    </h3>
                    {editable ? (
                      <textarea
                        value={edit[k]}
                        rows={k === "goals" ? 9 : 5}
                        onChange={(ev) => setEdit({ ...edit, [k]: ev.target.value })}
                        aria-label={reviewSectionLabels[k]}
                        className={cn(inputClass, "mt-1.5 h-auto py-2 leading-relaxed")}
                      />
                    ) : (
                      <Cited text={current.sections[k]} onCite={setFocus} />
                    )}
                  </div>
                ))}
              </div>

              {unknown.length > 0 && (
                <p className="mt-4 flex items-start gap-2 rounded-control border border-over bg-over-bg px-3 py-2 text-small text-ink-900">
                  <AlertTriangle className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
                  {unknown.join(", ")} {unknown.length === 1 ? "isn't" : "aren't"} in the evidence.
                  Remove or correct {unknown.length === 1 ? "that citation" : "those citations"}{" "}
                  before signing.
                </p>
              )}

              {current.goalSuggestions.length > 0 && (
                <div className="mt-5 rounded-card border border-border bg-surface p-4">
                  <p className="flex items-center gap-2 text-small font-semibold text-ink-900">
                    <Target className="size-4 text-accent" aria-hidden="true" /> Suggested goal
                    changes
                    <Tag tone="outline">Not applied</Tag>
                  </p>
                  <p className="text-caption text-ink-500">
                    Goals change only on the treatment plan, by you.
                  </p>
                  <ul className="mt-2 flex flex-col gap-2">
                    {current.goalSuggestions.map((g) => {
                      const item = current.evidence.items.find((i) => i.id === g.goalId);
                      return (
                        <li
                          key={g.goalId}
                          className="rounded-control bg-sunken px-3 py-2 text-small"
                        >
                          <span className="font-semibold text-ink-900">{g.goal}</span>
                          <span className="block text-ink-700">{g.suggestion}</span>
                          {item && (
                            <Link
                              href={item.href}
                              className="text-caption font-semibold text-accent"
                            >
                              Open the plan to change this goal
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {current.status === "signed" && current.signed && (
                <div className="mt-5 flex items-center gap-3 border-t border-border pt-4">
                  <Lock className="size-4 text-ink-500" aria-hidden="true" />
                  <span>
                    <span className="block font-display text-h2 text-ink-900">
                      {current.signed.byName}
                    </span>
                    <span className="text-caption text-ink-500">
                      Treating therapist · signed {stamp(current.signed.at)}
                    </span>
                  </span>
                </div>
              )}

              {d.canWrite && (
                <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                  {editable && (
                    <>
                      <span className="mr-auto text-caption text-ink-500">
                        {dirty ? "Unsaved changes" : `Saved · ${stamp(current.updatedAt)}`}
                      </span>
                      <Button
                        disabled={!dirty}
                        loading={busy === "save"}
                        onClick={() =>
                          act(
                            "save",
                            { type: "save", versionId: current.id, sections: edit },
                            "Saved",
                          )
                        }
                      >
                        Save draft
                      </Button>
                      <Button
                        variant="primary"
                        disabled={dirty || unknown.length > 0}
                        onClick={() => setSigning(true)}
                      >
                        <FileSignature className="size-4" aria-hidden="true" /> Sign review
                      </Button>
                    </>
                  )}
                  {current.status === "signed" && !hasDraft && (
                    <Button onClick={() => setAmending(true)}>Amend (new version)</Button>
                  )}
                </div>
              )}
              {editable && dirty && (
                <p className="mt-2 text-right text-caption text-ink-500">Save before signing.</p>
              )}
            </section>
          )}

          {d.versions.length > 0 && (
            <section className="rounded-card border border-border bg-surface p-4">
              <p className="label-caps text-ink-500">Versions</p>
              <ul className="mt-2 flex flex-col gap-1">
                {d.versions.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => setPickedId(v.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-left text-small hover:bg-canvas",
                        v.id === current?.id && "bg-accent-tint",
                      )}
                    >
                      <span className="font-mono text-caption">v{v.version}</span>
                      <span className="flex-1 text-ink-700">
                        {v.signed
                          ? `Signed by ${v.signed.byName}, ${stamp(v.signed.at)}`
                          : `Started by ${v.createdBy}, ${stamp(v.createdAt)}`}
                      </span>
                      <Tag tone={statusTone[v.status]}>{statusLabel[v.status]}</Tag>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">
          <section className="overflow-hidden rounded-card border border-border bg-surface">
            <header className="border-b border-border px-4 py-3">
              <h2 className="text-section font-semibold text-ink-900">Evidence</h2>
              <p className="text-caption text-ink-500">
                {current && current.status !== "draft"
                  ? "As it was when this version was written."
                  : "From signed records only."}{" "}
                {shownEvidence.items.length} items.
              </p>
            </header>
            <ul className="divide-y divide-border">
              {shownEvidence.items.map((i) => (
                <li
                  key={i.id}
                  id={`ev-${i.id}`}
                  className={cn("px-4 py-3 transition-colors", focus === i.id && "bg-accent-tint")}
                >
                  <p className="flex items-center gap-2 text-small">
                    <span className="rounded-tag bg-sunken px-1.5 font-mono text-caption font-semibold text-ink-900">
                      {i.id}
                    </span>
                    <span className="flex-1 font-semibold text-ink-900">{i.label}</span>
                  </p>
                  <p className="mt-0.5 text-caption text-ink-500">
                    {kindLabel[i.kind]}
                    {i.date ? ` · ${showDay(i.date)}` : ""}
                  </p>
                  <p className="mt-1 line-clamp-4 text-caption whitespace-pre-line text-ink-700">
                    {i.text}
                  </p>
                </li>
              ))}
            </ul>
            {shownEvidence.gaps.length > 0 && (
              <div className="border-t border-border bg-watch-bg px-4 py-3 text-caption text-ink-900">
                <p className="font-semibold">Not in the evidence</p>
                <ul className="mt-1 list-disc pl-4">
                  {shownEvidence.gaps.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </aside>
      </div>

      {signing && current && (
        <Dialog
          title={`Sign review v${current.version}`}
          description="Once signed it can't be edited. Changes are made as a new version with a reason."
          onRequestClose={() => setSigning(false)}
          size="sm"
          footer={
            <>
              <Button onClick={() => setSigning(false)}>Cancel</Button>
              <Button
                variant="primary"
                loading={busy === "sign"}
                onClick={async () => {
                  if (
                    await act(
                      "sign",
                      { type: "sign", versionId: current.id, confirm: true },
                      "Review signed",
                    )
                  )
                    setSigning(false);
                }}
              >
                I&apos;ve checked it · Sign
              </Button>
            </>
          }
        >
          <ul className="flex flex-col gap-2 text-small text-ink-700">
            <li>Every statement matches the evidence it cites.</li>
            <li>Anything the evidence doesn&apos;t support has been removed or corrected.</li>
            <li>Goal changes will be made on the plan, separately.</li>
          </ul>
        </Dialog>
      )}
      {amending && current && (
        <AmendDialog
          busy={busy === "amend"}
          onClose={() => setAmending(false)}
          onAmend={async (reason) => {
            if (
              await act(
                "amend",
                { type: "amend", versionId: current.id, reason },
                "New version started",
              )
            )
              setAmending(false);
          }}
        />
      )}
    </>
  );
}

/** Review text with its [E3] citations as buttons that highlight the evidence. */
function Cited({ text, onCite }: { text: string; onCite: (id: string) => void }) {
  if (!text.trim()) return <p className="mt-1 text-small text-ink-500">Not written.</p>;
  const parts = text.split(/(\[E\d{1,3}\])/g);
  return (
    <p className="mt-1 text-small leading-relaxed whitespace-pre-line text-ink-900">
      {parts.map((p, i) => {
        const m = /^\[(E\d{1,3})\]$/.exec(p);
        return m ? (
          <button
            key={i}
            type="button"
            onClick={() => {
              onCite(m[1]!);
              document
                .getElementById(`ev-${m[1]}`)
                ?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
            className="mx-0.5 cursor-pointer rounded-tag bg-accent-tint px-1 font-mono text-caption font-semibold text-accent"
          >
            {m[1]}
          </button>
        ) : (
          <span key={i}>{p}</span>
        );
      })}
    </p>
  );
}

function AmendDialog({
  busy,
  onClose,
  onAmend,
}: {
  busy: boolean;
  onClose: () => void;
  onAmend: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog
      title="Amend the signed review"
      description="The signed version stays as it is. A new draft version starts from it."
      onRequestClose={onClose}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={reason.trim().length < 5}
            onClick={() => onAmend(reason)}
          >
            Start new version
          </Button>
        </>
      }
    >
      <label className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-ink-700">Why is it being amended?</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
      </label>
    </Dialog>
  );
}
