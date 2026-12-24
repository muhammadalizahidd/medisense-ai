"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {} from "@/components/ui/page";
import {} from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import { api } from "@/lib/live/client";
import {} from "@/lib/permissions/pages";
import { relativeTime, shortDate, slotLabel } from "@/lib/live/time";
import type { AssignmentDto, DocumentDto, NeedDto } from "@/lib/live/types";
import { EmptyNote, needLabel, needTone, Panel, Skeleton } from "./bits";
import {} from "./care-sheets";
import {} from "./clinical-panel";
import { MatchPicker } from "./match-picker";
import { CloseService, type Act } from "./participant-profile";
import {} from "./patient-brief";
import {} from "./patient-history";
import {} from "./visit-list";
import { statusTone, type AssessRow } from "@/lib/live/assess";
import {} from "@/components/ui/sheet";
import {} from "./patient-actions";
import {} from "./quick-book";
import {} from "./intake/clinical-review-panel";
import {} from "./intake/add-service-sheet";
import {} from "./intake/pending-intake";

export function NeedPanel({
  clientId,
  need,
  assignments,
  onChange,
  busy: closing,
  act,
}: {
  clientId: string;
  need: NeedDto;
  assignments: AssignmentDto[];
  onChange: () => void;
  busy: boolean;
  act: Act;
}) {
  const mine = assignments.filter((a) => a.needId === need.id);
  const current = mine.find((a) => a.status === "pending" || a.status === "accepted");
  const past = mine.filter((a) => a.status === "declined" || a.status === "withdrawn");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function withdraw(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/care/requests/${id}`, { method: "DELETE" });
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't withdraw the request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title={`${need.support} · ${need.frequency}`}
      action={
        <div className="flex items-center gap-2">
          {need.status === "assigned" && <CloseService need={need} busy={closing} act={act} />}
          <Tag tone={needTone[need.status]}>{needLabel[need.status]}</Tag>
        </div>
      }
    >
      <p className="-mt-2 mb-4 text-caption text-ink-500">
        {need.discipline} · {need.location}
        {need.details ? ` · ${need.details}` : ""}
      </p>
      {past.length > 0 && (
        <ul className="mb-4 flex flex-col gap-1.5">
          {past.map((a) => (
            <li
              key={a.id}
              className="rounded-control bg-canvas px-3 py-2 text-caption text-ink-700"
            >
              {a.status === "declined"
                ? `${a.therapistName} declined: ${a.declineReason ?? "no reason given"}`
                : `Request to ${a.therapistName} was withdrawn`}
              {" · "}
              {relativeTime(a.createdAt)}
            </li>
          ))}
        </ul>
      )}
      {need.status === "needs-therapist" && (
        <MatchPicker
          clientId={clientId}
          needId={need.id}
          discipline={need.discipline}
          onSent={onChange}
        />
      )}
      {current?.status === "pending" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-watch-bg bg-watch-bg px-4 py-3">
          <p className="text-small">
            Waiting for <strong>{current.therapistName}</strong> to accept. First visit held for{" "}
            <strong>{slotLabel(current.firstVisit)}</strong>. Sent {relativeTime(current.createdAt)}
            .
          </p>
          <Button size="sm" disabled={busy} onClick={() => withdraw(current.id)}>
            {busy ? "Withdrawing…" : "Withdraw request"}
          </Button>
        </div>
      )}
      {current?.status === "accepted" && (
        <p className="rounded-control border border-healthy-bg bg-healthy-bg px-4 py-3 text-small">
          <strong>{current.therapistName}</strong> accepted. First visit{" "}
          <strong>{slotLabel(current.firstVisit)}</strong>. The patient and therapist can now
          message each other.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-small text-over">
          {error}
        </p>
      )}
      {need.status !== "needs-therapist" && !current && <EmptyNote title="No request on record." />}
    </Panel>
  );
}

/** Stored documents; opening one is recorded in the audit trail. */
export function DocumentList({ documents }: { documents: DocumentDto[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {documents.map((d) => (
        <li key={d.id}>
          <a
            href={`/api/documents/${d.id}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-control border border-border px-3 py-2 hover:bg-canvas"
          >
            <FileText className="size-4 flex-none text-accent" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-small font-semibold">{d.name}</span>
              <span className="block text-caption text-ink-500">
                {d.kind} · {Math.max(1, Math.round(d.size / 1024))} KB · {d.uploadedBy}
                {d.status && d.status !== "Accepted" && ` · ${d.status.toLowerCase()}`}
                {(d.version ?? 1) > 1 && ` · version ${d.version}`}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** This patient's assessments, each opening its own record. */
export function AssessmentsTab({
  rows,
  base = "/care/assessments",
}: {
  rows: AssessRow[] | null;
  base?: "/care/assessments" | "/therapist/assessments";
}) {
  if (!rows) return <Skeleton className="h-48" />;
  if (rows.length === 0) {
    return (
      <EmptyNote title="No assessments yet">
        One starts when the therapist begins an initial assessment for an accepted service.
      </EmptyNote>
    );
  }
  return (
    <Panel title="Assessments">
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id}>
            <Link
              href={`${base}/${r.id}`}
              className="group flex flex-wrap items-center gap-x-4 gap-y-2 py-3 hover:no-underline"
            >
              <span className="flex size-10 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
                <FileText className="size-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold text-ink-900 group-hover:text-accent">
                  {r.support}
                </span>
                <span className="block truncate text-caption text-ink-500">
                  <span className="font-mono">{r.ref}</span> · {r.clinician} · {r.purpose}
                </span>
              </span>
              <span
                className="flex w-36 flex-none items-center gap-2"
                aria-label={`${r.progress}% complete`}
              >
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                  <span
                    className="block h-full rounded-full bg-accent-fill"
                    style={{ width: `${r.progress}%` }}
                  />
                </span>
                <span className="w-9 text-right text-caption text-ink-700">{r.progress}%</span>
              </span>
              <span className="w-28 flex-none text-caption text-ink-500">
                {r.due ? `Due ${shortDate(r.due)}` : `Updated ${shortDate(r.updatedAt)}`}
              </span>
              <Tag tone={statusTone[r.status]}>{r.status}</Tag>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
