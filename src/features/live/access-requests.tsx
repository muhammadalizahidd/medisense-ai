"use client";

import { CircleCheck, CircleX, ShieldAlert, Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, ApiError, useResource } from "@/lib/live/client";
import { accessScopes, type AccessRequestDto, type AccessScope } from "@/lib/live/family";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/live/time";
import { ErrorNote, Skeleton } from "./bits";
import { TextArea } from "./form-bits";

/** A date of birth needs its year: "11 Dec 2019". */
const birthDate = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

const SCOPE_HELP: Record<AccessScope, string> = {
  Appointments: "See visits, confirm them, and ask to change or cancel",
  Telehealth: "Join video visits",
  "Care plan": "Read the shared plan and goals, log home practice, check-ins",
  Documents: "Open shared letters and reports, upload documents",
  Messages: "Message the care team about this patient",
  Payments: "See funding and invoices, and pay",
};

type Filter = "Pending" | "Approved" | "Rejected" | "Revoked";

/**
 * Staff verification of family access (Patient App & Web Portal spec, section 5): a parent or
 * representative asked to see a patient's record. Staff compare what was typed with the record it
 * matched, check the relationship, then approve or reject; an approved link can be revoked.
 */
export function FamilyAccessRequests() {
  const res = useResource<{ requests: AccessRequestDto[] }>(
    "/api/care/access-requests",
    (e) => e.type === "care",
  );
  const [filter, setFilter] = useState<Filter>("Pending");
  const [deciding, setDeciding] = useState<{
    r: AccessRequestDto;
    decision: "Reject" | "Revoke";
  } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  /** Approving, or changing what an approved link shares: the modules to tick. */
  const [sharing, setSharing] = useState<{ r: AccessRequestDto; scope: AccessScope[] } | null>(
    null,
  );
  if (res.error && !res.data) return <ErrorNote message={res.error} onRetry={res.reload} />;
  if (!res.data) return <Skeleton className="h-40" />;
  const all = res.data.requests;
  const rows = all.filter((r) => r.status === filter);
  const count = (s: Filter) => all.filter((r) => r.status === s).length;

  async function decide(
    r: AccessRequestDto,
    decision: "Approve" | "Reject" | "Revoke" | "Scope",
    why = "",
    scope: AccessScope[] = [],
  ) {
    setBusy(r.id);
    try {
      const out = await api<{ message: string }>("/api/care/access-requests", {
        body: { id: r.id, decision, reason: why, scope },
      });
      toast(out.message, { tone: "success" });
      res.reload();
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't go through.", { tone: "error" });
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-card border border-border bg-surface shadow-lift">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
        <span className="grid size-9 place-items-center rounded-control bg-accent-tint text-accent">
          <Users className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-section font-semibold text-ink-900">Family access requests</h2>
          <p className="text-caption text-ink-500">
            Parents and representatives asking to see a patient&apos;s record. Check the details and
            the relationship first.
          </p>
        </div>
        <Segmented
          label="Status"
          value={filter}
          onChange={setFilter}
          options={(["Pending", "Approved", "Rejected", "Revoked"] as const).map((s) => ({
            id: s,
            label: `${s} (${count(s)})`,
          }))}
        />
      </header>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-small text-ink-500">
          {filter === "Pending" ? "Nothing waiting." : `No ${filter.toLowerCase()} requests.`}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => {
            const nameMatches =
              r.matched &&
              r.matched.name.toLowerCase().trim() === r.entered.patientName.toLowerCase().trim();
            return (
              <li
                key={r.id}
                className="grid gap-4 px-5 py-4 lg:grid-cols-[1.1fr_1.3fr_auto] lg:items-center"
              >
                <div className="min-w-0">
                  <p className="text-small font-semibold text-ink-900">{r.account.name}</p>
                  <p className="truncate text-caption text-ink-500">{r.account.email}</p>
                  <p className="mt-1 text-caption text-ink-700">
                    <Tag tone="outline">{r.relationship}</Tag>{" "}
                    <span className="text-ink-500">asked {relativeTime(r.requestedAt)}</span>
                  </p>
                  {r.note && (
                    <p className="mt-1 text-caption text-ink-700">&ldquo;{r.note}&rdquo;</p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-control bg-canvas p-3 text-caption">
                  <div>
                    <p className="label-caps text-ink-500">They entered</p>
                    <p className="mt-1 font-semibold text-ink-900">{r.entered.patientName}</p>
                    <p className="font-mono text-ink-700">{r.entered.mrn}</p>
                    <p className="text-ink-700">Born {birthDate(r.entered.dob)}</p>
                  </div>
                  <div>
                    <p className="label-caps text-ink-500">Matched record</p>
                    {r.matched ? (
                      <>
                        <p className="mt-1 flex items-center gap-1 font-semibold text-ink-900">
                          {nameMatches ? (
                            <CircleCheck
                              className="size-3.5 text-healthy"
                              aria-label="Name matches"
                            />
                          ) : (
                            <ShieldAlert
                              className="size-3.5 text-watch"
                              aria-label="Name differs"
                            />
                          )}
                          {r.matched.name}
                        </p>
                        <p className="font-mono text-ink-700">{r.matched.mrn}</p>
                        {!nameMatches && (
                          <p className="text-watch">Name differs: check before approving</p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1 flex items-center gap-1 font-semibold text-over">
                        <CircleX className="size-3.5" aria-hidden="true" /> No record matched
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {r.status === "Pending" ? (
                    <>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!r.matched}
                        loading={busy === r.id}
                        onClick={() =>
                          setSharing({
                            r,
                            scope: accessScopes.filter((s) => r.scope.includes(s)),
                          })
                        }
                      >
                        Approve
                      </Button>
                      <Button size="sm" onClick={() => setDeciding({ r, decision: "Reject" })}>
                        Reject
                      </Button>
                    </>
                  ) : r.status === "Approved" ? (
                    <>
                      <span className="flex max-w-80 flex-wrap justify-end gap-1">
                        {r.scope.map((s) => (
                          <Tag key={s} tone="outline">
                            {s}
                          </Tag>
                        ))}
                      </span>
                      <span className="text-caption text-ink-500">
                        By {r.decidedBy} · {r.decidedAt ? relativeTime(r.decidedAt) : ""}
                      </span>
                      <Button
                        size="sm"
                        onClick={() =>
                          setSharing({ r, scope: accessScopes.filter((s) => r.scope.includes(s)) })
                        }
                      >
                        Edit access
                      </Button>
                      <Button
                        size="sm"
                        variant="soft-danger"
                        onClick={() => setDeciding({ r, decision: "Revoke" })}
                      >
                        Revoke
                      </Button>
                    </>
                  ) : (
                    <span className="max-w-56 text-caption text-ink-500">
                      {r.status} by {r.decidedBy}
                      {r.reason ? `: ${r.reason}` : ""}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {sharing && (
        <Sheet
          size="sm"
          title={
            sharing.r.status === "Approved" ? "What they can see" : "Approve and choose access"
          }
          description={`${sharing.r.account.name} · ${sharing.r.relationship} of ${
            sharing.r.matched?.name ?? sharing.r.entered.patientName
          }`}
          onClose={() => setSharing(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setSharing(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={sharing.scope.length === 0}
                loading={busy === sharing.r.id}
                onClick={async () => {
                  const done = await decide(
                    sharing.r,
                    sharing.r.status === "Approved" ? "Scope" : "Approve",
                    "",
                    sharing.scope,
                  );
                  if (done) setSharing(null);
                }}
              >
                {sharing.r.status === "Approved" ? "Save access" : "Approve"}
              </Button>
            </>
          }
        >
          <p className="mb-3 text-small text-ink-700">
            Tick only what this person needs. Clinical notes are never shared, and only the patient
            can change their own details.
          </p>
          <ul className="flex flex-col gap-2">
            {accessScopes.map((s) => {
              const on = sharing.scope.includes(s);
              return (
                <li key={s}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors",
                      on ? "border-accent bg-accent-tint" : "border-border hover:border-accent",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setSharing({
                          ...sharing,
                          scope: on
                            ? sharing.scope.filter((x) => x !== s)
                            : accessScopes.filter((x) => x === s || sharing.scope.includes(x)),
                        })
                      }
                      className="mt-0.5 size-4 accent-(--color-accent)"
                    />
                    <span>
                      <span className="block text-small font-semibold text-ink-900">{s}</span>
                      <span className="block text-caption text-ink-500">{SCOPE_HELP[s]}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
      {deciding && (
        <Sheet
          size="sm"
          title={deciding.decision === "Reject" ? "Reject this request" : "Remove this access"}
          description={`${deciding.r.account.name} · ${deciding.r.entered.patientName}`}
          onClose={() => setDeciding(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDeciding(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={reason.trim().length < 3}
                loading={busy === deciding.r.id}
                onClick={async () => {
                  if (await decide(deciding.r, deciding.decision, reason)) {
                    setDeciding(null);
                    setReason("");
                  }
                }}
              >
                {deciding.decision === "Reject" ? "Reject request" : "Revoke access"}
              </Button>
            </>
          }
        >
          <TextArea
            label={
              deciding.decision === "Reject"
                ? "Reason (the person sees this)"
                : "Why access is being removed"
            }
            required
            value={reason}
            onChange={setReason}
          />
        </Sheet>
      )}
    </section>
  );
}
