"use client";

import { ClipboardCheck, FlaskConical, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import {
  consentKeys,
  consentStates,
  consentTitles,
  modes,
  purposes,
  respondentRoles,
  riskReviews,
  startIssues,
  templatesFor,
  type AssessDto,
  type ConsentKey,
} from "@/lib/live/assess";
import { FCard } from "../funding-bits";
import { dayOnly, when } from "../ops-bits";
import type { Post } from "../assess-workspace";
import { RoomCard } from "./recording-bar";

const opts = (list: readonly string[]) => list.map((o) => <option key={o}>{o}</option>);

const consentNote: Record<ConsentKey, string> = {
  assessment: "Agreement to be assessed today.",
  sharing: "Whether the findings can be shared with the people involved in the care.",
  recording: "Voice only, and only if the patient says yes. The assessment goes ahead either way.",
};

const consentValue = (a: AssessDto, k: ConsentKey) =>
  k === "assessment" ? a.consent : k === "sharing" ? a.shareConsent : a.recordingConsent;

/** The plan fields `configure` needs, so one card can change its own part and keep the rest. */
const planOf = (a: AssessDto) => ({
  type: "configure" as const,
  purpose: a.purpose as (typeof purposes)[number],
  purposeOther: a.purposeOther,
  templateId: a.templateId,
  mode: a.mode as (typeof modes)[number],
  modeOther: a.modeOther,
  consent: a.consent as (typeof consentStates)[number],
  photoConsent: a.photoConsent as (typeof consentStates)[number],
  risk: a.risk as (typeof riskReviews)[number],
  riskNote: a.riskNote,
});

/** Whether the assessment has begun, including ones that were started before check-in existed. */
export const hasStarted = (a: AssessDto) =>
  Boolean(a.startedAt) ||
  ["In Progress", "Paused", "Pending Review", "Pending Signature", "Finalised", "Amended"].includes(
    a.status,
  );

/** What still stops this assessment starting; empty once it has started. */
export function checkInIssues(a: AssessDto): string[] {
  if (hasStarted(a)) return [];
  return startIssues({
    respondents: a.respondents.length,
    consent: a.consent,
    risk: a.risk,
    identityConfirmed: Boolean(a.checkIn?.identityConfirmed),
    safeToProceed: Boolean(a.checkIn?.safeToProceed),
  });
}

/**
 * Step 1: arrival, consent and the safety screen. The recording choice is stored here, and the
 * recorder reads it later; declining anything never stops the assessment, apart from the
 * assessment consent itself.
 */
export function CheckInStep({
  a,
  post,
  onStarted,
}: {
  a: AssessDto;
  post: Post;
  onStarted: () => void;
}) {
  const edit = a.canEdit;
  const started = hasStarted(a);
  const issues = checkInIssues(a);
  const [resp, setResp] = useState({ name: "", role: "Guardian", permission: "" });
  const [risk, setRisk] = useState({ risk: a.risk, riskNote: a.riskNote });
  const [plan, setPlan] = useState({
    purpose: a.purpose,
    purposeOther: a.purposeOther,
    templateId: a.templateId,
    mode: a.mode,
    modeOther: a.modeOther,
  });
  const [consent, setConsent] = useState<Record<ConsentKey, { state: string; by: string }>>(
    () =>
      Object.fromEntries(
        consentKeys.map((k) => [k, { state: consentValue(a, k), by: a.consentLog[k]?.by ?? "" }]),
      ) as Record<ConsentKey, { state: string; by: string }>,
  );
  const checkIn = (patch: { identityConfirmed?: boolean; safeToProceed?: boolean }) =>
    post(
      {
        type: "checkin",
        identityConfirmed: a.checkIn?.identityConfirmed ?? false,
        safeToProceed: a.checkIn?.safeToProceed ?? false,
        ...patch,
      },
      "Check-in saved",
    );
  const templates = templatesFor(a.discipline, a.support);

  return (
    <div className="flex flex-col gap-5">
      <FCard
        icon={Users}
        title="Arrival check-in"
        sub={
          a.checkIn
            ? `Checked in ${when(a.checkIn.at)} by ${a.checkIn.by}`
            : "Who is here, and that it is safe to go ahead"
        }
        flush
      >
        <ul className="divide-y divide-border">
          {a.respondents.length === 0 && (
            <li className="px-5 py-3 text-small text-ink-500">Nobody recorded yet.</li>
          )}
          {a.respondents.map((r) => (
            <li key={r.id} className="px-5 py-2.5 text-small">
              <span className="font-semibold text-ink-900">{r.name}</span> · {r.role}
              <span className="block text-caption text-ink-500">
                {r.permission || "Permission not recorded"}
              </span>
            </li>
          ))}
        </ul>
        {edit && !started && (
          <div className="flex flex-wrap gap-2 border-t border-border p-4">
            <input
              aria-label="Name"
              placeholder="Name"
              value={resp.name}
              onChange={(e) => setResp({ ...resp, name: e.target.value })}
              className="h-9 min-w-40 flex-1 rounded-control border border-border-strong px-2 text-small"
            />
            <div className="w-40">
              <Select
                aria-label="Role"
                className="h-9"
                value={resp.role}
                onChange={(e) => setResp({ ...resp, role: e.target.value })}
              >
                {opts(respondentRoles)}
              </Select>
            </div>
            <input
              aria-label="Permission"
              placeholder="Permission or authority (optional)"
              value={resp.permission}
              onChange={(e) => setResp({ ...resp, permission: e.target.value })}
              className="h-9 w-full rounded-control border border-border-strong px-2 text-small"
            />
            <Button
              size="sm"
              disabled={resp.name.trim().length < 2}
              onClick={async () => {
                if (await post({ type: "respondent", ...resp }, "Added"))
                  setResp({ name: "", role: "Guardian", permission: "" });
              }}
            >
              Add person
            </Button>
          </div>
        )}
        <div className="flex flex-col gap-3 border-t border-border p-5">
          <label className="flex items-center justify-between gap-4 text-small text-ink-900">
            I have confirmed who I am seeing
            <Switch
              on={Boolean(a.checkIn?.identityConfirmed)}
              label="Identity confirmed"
              disabled={!edit || started}
              onToggle={() => checkIn({ identityConfirmed: !a.checkIn?.identityConfirmed })}
            />
          </label>
          <label className="flex items-center justify-between gap-4 text-small text-ink-900">
            It is safe to go ahead
            <Switch
              on={Boolean(a.checkIn?.safeToProceed)}
              label="Safe to go ahead"
              disabled={!edit || started}
              onToggle={() => checkIn({ safeToProceed: !a.checkIn?.safeToProceed })}
            />
          </label>
        </div>
      </FCard>

      <FCard
        icon={ClipboardCheck}
        title="Consent"
        sub="Three separate answers. Only the first one is needed to go ahead."
      >
        <ul className="flex flex-col gap-5">
          {consentKeys.map((k) => {
            const c = consent[k];
            const log = a.consentLog[k];
            const dirty =
              c.state !== consentValue(a, k) ||
              (c.state === "Obtained" && c.by !== (log?.by ?? ""));
            return (
              <li key={k} className="grid gap-3 sm:grid-cols-[1fr_11rem_1fr_auto] sm:items-end">
                <div>
                  <p className="text-small font-semibold text-ink-900">{consentTitles[k]}</p>
                  <p className="text-caption text-ink-500">{consentNote[k]}</p>
                  {log && c.state === "Obtained" && !dirty && (
                    <p className="text-caption text-ink-500">
                      Given by {log.by}, {dayOnly(log.at)}
                    </p>
                  )}
                </div>
                <Select
                  aria-label={`${consentTitles[k]} consent`}
                  disabled={!edit || started}
                  value={c.state}
                  onChange={(e) => setConsent({ ...consent, [k]: { ...c, state: e.target.value } })}
                >
                  {opts(consentStates)}
                </Select>
                {c.state === "Obtained" ? (
                  <input
                    aria-label={`Who gave the ${consentTitles[k].toLowerCase()} consent`}
                    placeholder="Given by"
                    disabled={!edit || started}
                    value={c.by}
                    onChange={(e) => setConsent({ ...consent, [k]: { ...c, by: e.target.value } })}
                    className={inputClass}
                  />
                ) : (
                  <span />
                )}
                <Button
                  size="sm"
                  disabled={
                    !edit || started || !dirty || (c.state === "Obtained" && c.by.trim().length < 2)
                  }
                  onClick={() =>
                    post(
                      { type: "consent", key: k, state: c.state, givenBy: c.by },
                      "Consent saved",
                    )
                  }
                >
                  Save
                </Button>
              </li>
            );
          })}
        </ul>
      </FCard>

      <FCard
        icon={ShieldAlert}
        title="Safety screen"
        sub="A concern goes to the Clinical Lead to review. It is an operational flag, not a diagnosis."
        footer={
          edit &&
          !started && (
            <Button
              variant="primary"
              onClick={() =>
                post(
                  { ...planOf(a), ...risk },
                  "Safety screen saved",
                  risk.risk === "Concern" || risk.risk === "Escalated"
                    ? "A Clinical Lead review task was raised"
                    : undefined,
                )
              }
            >
              Save safety screen
            </Button>
          )
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Outcome of the screen">
            <Select
              aria-label="Safety screen"
              disabled={!edit || started}
              value={risk.risk}
              onChange={(e) => setRisk({ ...risk, risk: e.target.value })}
            >
              {opts(riskReviews)}
            </Select>
          </Field>
          <Field label="Note">
            <input
              className={inputClass}
              disabled={!edit || started}
              value={risk.riskNote}
              onChange={(e) => setRisk({ ...risk, riskNote: e.target.value })}
            />
          </Field>
        </div>
      </FCard>

      <FCard
        icon={FlaskConical}
        title="Purpose and template"
        sub="Chosen from the discipline and setting. Change it only if it is wrong."
        footer={
          edit &&
          !started && (
            <Button onClick={() => post({ ...planOf(a), ...plan }, "Plan saved")}>Save</Button>
          )
        }
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Purpose">
            <Select
              aria-label="Purpose"
              disabled={!edit || started}
              value={plan.purpose}
              onChange={(e) => setPlan({ ...plan, purpose: e.target.value })}
            >
              {opts(purposes)}
            </Select>
          </Field>
          <Field label="Where">
            <Select
              aria-label="Where"
              disabled={!edit || started}
              value={plan.mode}
              onChange={(e) => setPlan({ ...plan, mode: e.target.value })}
            >
              {opts(modes)}
            </Select>
          </Field>
          <Field label="Template">
            <Select
              aria-label="Template"
              disabled={!edit || started}
              value={plan.templateId}
              onChange={(e) => setPlan({ ...plan, templateId: e.target.value })}
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} · v{t.version}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </FCard>

      {a.mode === "Telehealth" && (
        <section className="rounded-card border border-border bg-surface px-5 py-4">
          <RoomCard a={a} post={post} />
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-surface px-5 py-4">
        <div className="min-w-0 flex-1">
          {started ? (
            <p className="flex items-center gap-2 text-small font-semibold text-healthy">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Assessment started{a.startedAt ? ` ${when(a.startedAt)}` : ""}.
            </p>
          ) : issues.length ? (
            <>
              <p className="text-small font-semibold text-ink-900">Before you start</p>
              <ul className="list-disc pl-5 text-small text-ink-700">
                {issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-small text-ink-900">
              Everything is in place.{" "}
              {a.mode === "Telehealth" ? (
                <Tag tone="outline">Recorded by the video room</Tag>
              ) : a.recordingConsent === "Obtained" ? (
                <Tag tone="outline">Voice recording agreed</Tag>
              ) : (
                <Tag tone="outline">Not recording</Tag>
              )}
            </p>
          )}
        </div>
        {edit && (
          <Button
            variant="primary"
            disabled={!started && issues.length > 0}
            onClick={async () => {
              if (started || (await post({ type: "start" }, "Assessment started"))) onStarted();
            }}
          >
            {started ? "Continue to Assess" : "Start assessment"}
          </Button>
        )}
      </section>
    </div>
  );
}
