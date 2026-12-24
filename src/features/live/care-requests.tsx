"use client";

import { ArrowRight, HeartHandshake, RotateCcw, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, ApiError, useResource } from "@/lib/live/client";
import type {
  CareRequestDto,
  CareRequestsDto,
  RequestKind,
  RequestStatus,
} from "@/lib/live/care-request";
import { relativeTime } from "@/lib/live/time";
import { EmptyNote, ErrorNote, Skeleton } from "./bits";
import { TextArea } from "./form-bits";

/*
 * Requests for therapy sent from someone's own account, the same on the website and in the patient
 * app: what was asked, where it is, why it was declined and a way to ask again.
 */

export type OpenRequest = { kind: RequestKind; from?: string };

/** The request form, opened for one kind of request and, when asking again, with those answers. */
export const requestFormUrl = ({ kind, from }: OpenRequest) =>
  `/refer/app?for=${kind}${from ? `&from=${from}` : ""}`;

export function useCareRequests(enabled = true) {
  return useResource<CareRequestsDto>(enabled ? "/api/me/care-requests" : null, (e) =>
    ["care", "notification"].includes(e.type),
  );
}
export type RequestsResource = ReturnType<typeof useCareRequests>;

const TONE: Record<RequestStatus, TagTone> = {
  Sent: "available",
  "Being reviewed": "available",
  "Information needed": "watch",
  Waitlisted: "watch",
  Accepted: "healthy",
  Declined: "over",
  Withdrawn: "neutral",
};

const NEXT: Record<RequestStatus, string> = {
  Sent: "Our admin team will look at it soon.",
  "Being reviewed": "Our admin team is checking the details.",
  "Information needed": "We need one more thing from you.",
  Waitlisted: "We can't start yet. It keeps its place and we'll be in touch.",
  Accepted: "We're finding the right therapist, or have found one.",
  Declined: "",
  Withdrawn: "You took this request back.",
};

/** The two ways to ask, as large buttons. */
export function RequestButtons({
  data,
  onOpen,
}: {
  data: CareRequestsDto | null;
  onOpen: (ask: OpenRequest) => void;
}) {
  const choices = [
    {
      kind: "self" as const,
      icon: HeartHandshake,
      title: data?.isPatient ? "Request another service" : "Request therapy",
      line: data?.selfOpen
        ? "Your last request is still being reviewed."
        : "For yourself. An admin reviews it, then finds your therapist.",
      off: !data || data.selfOpen,
    },
    {
      kind: "family" as const,
      icon: UserPlus,
      title: "Add a family member",
      line: "For a child or someone you care for. You manage their care from here.",
      off: !data,
    },
  ].filter((c) => c.kind === "self" || data?.canAddFamily !== false);
  return (
    <div className="@container">
      <div className="grid gap-4 @xl:grid-cols-2">
        {choices.map((c) => (
          <button
            key={c.kind}
            type="button"
            disabled={c.off}
            onClick={() => onOpen({ kind: c.kind })}
            className="flex cursor-pointer items-center gap-4 rounded-card border border-border bg-surface p-5 text-left transition-colors hover:border-accent disabled:cursor-default disabled:bg-sunken disabled:hover:border-border"
          >
            <span className="grid size-12 flex-none place-items-center rounded-control bg-accent-tint text-accent">
              <c.icon className="size-6" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-section font-semibold text-ink-900">{c.title}</span>
              <span className="mt-0.5 block text-small text-ink-700">{c.line}</span>
            </span>
            {!c.off && <ArrowRight className="size-5 flex-none text-accent" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MyRequests({
  requests,
  only,
  onOpen,
}: {
  requests: RequestsResource;
  only?: RequestKind;
  onOpen: (ask: OpenRequest) => void;
}) {
  if (requests.error && !requests.data)
    return <ErrorNote message={requests.error} onRetry={requests.reload} />;
  if (!requests.data) return <Skeleton className="h-28" />;
  const rows = requests.data.requests.filter((r) => !only || r.kind === only);
  if (!rows.length)
    return (
      <EmptyNote title="No requests yet.">
        Requests you send appear here, with where they&apos;re up to.
      </EmptyNote>
    );
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <RequestRow key={r.id} r={r} reload={requests.reload} onOpen={onOpen} />
      ))}
    </ul>
  );
}

function RequestRow({
  r,
  reload,
  onOpen,
}: {
  r: CareRequestDto;
  reload: () => void;
  onOpen: (ask: OpenRequest) => void;
}) {
  const [withdrawing, setWithdrawing] = useState(false);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (body: { type: "answer"; text: string } | { type: "withdraw" }) => {
    setBusy(true);
    try {
      const done = await api<{ message: string }>(`/api/me/care-requests/${r.id}`, { body });
      toast(done.message, { tone: "success" });
      reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't go through. Try again.", {
        tone: "error",
      });
    }
    setBusy(false);
  };
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-section font-semibold text-ink-900">
            {r.kind === "self" ? "Therapy for you" : r.name}
          </p>
          <p className="text-caption text-ink-500">
            {r.services.join(", ")} · sent {relativeTime(r.sentAt)} ·{" "}
            <span className="font-mono">{r.reference}</span>
          </p>
        </div>
        <Tag tone={TONE[r.status]}>{r.status}</Tag>
      </div>
      {r.status === "Declined" ? (
        <div className="mt-3 rounded-control bg-sunken p-3 text-small text-ink-900">
          <p className="font-semibold">Why we can&apos;t go ahead</p>
          <p className="mt-0.5">{r.message || "Our team will contact you with the reason."}</p>
        </div>
      ) : (
        <p className="mt-2 text-small text-ink-700">{NEXT[r.status]}</p>
      )}
      {r.status === "Information needed" && (
        <form
          className="mt-3 flex flex-col gap-3 rounded-control bg-watch-bg p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ type: "answer", text: answer });
          }}
        >
          <p className="text-small text-ink-900">{r.message}</p>
          <TextArea
            label="Your answer"
            required
            rows={2}
            assist={false}
            value={answer}
            onChange={setAnswer}
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            className="self-start"
            loading={busy}
            disabled={!answer.trim()}
          >
            Send answer
          </Button>
        </form>
      )}
      {(r.canRepeat || r.canWithdraw) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {r.canRepeat && (
            <Button size="sm" onClick={() => onOpen({ kind: r.kind, from: r.id })}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Request again
            </Button>
          )}
          {r.canWithdraw && (
            <Button size="sm" variant="ghost" onClick={() => setWithdrawing(true)}>
              Withdraw
            </Button>
          )}
        </div>
      )}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw this request?"
          confirmLabel="Withdraw"
          danger
          onClose={() => setWithdrawing(false)}
          onConfirm={async () => {
            await send({ type: "withdraw" });
            setWithdrawing(false);
          }}
        >
          We&apos;ll stop reviewing it. You can send a new one at any time.
        </ConfirmDialog>
      )}
    </li>
  );
}
