"use client";

import {
  ClipboardCheck,
  FlaskConical,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import {
  consentKeys,
  type consentStates,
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
import { when } from "../ops-bits";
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
  return startIssues({ consent: a.consent, risk: a.risk });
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
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", role: "Guardian", permission: "" });
  // Everything stays editable until the assessment is signed; a signed one changes only by amendment.
  const locked =
    Boolean(a.signed) || ["Finalised", "Amended", "Cancelled", "Pending Review"].includes(a.status);
  const templates = templatesFor(a.discipline, a.support);

  return (
    <div className="flex flex-col gap-5">
      <FCard
        icon={Users}
        title="Who is here"
        sub={
          a.checkIn
            ? `Started ${when(a.checkIn.at)} by ${a.checkIn.by}`
            : "The patient is added for you. Add anyone else who is present."
        }
        flush
      >
        <ul className="divide-y divide-border">
          <li className="px-5 py-2.5 text-small">
            <span className="font-semibold text-ink-900">{a.participant}</span> · Patient
          </li>
          {a.respondents.map((r) =>
            editing === r.id ? (
              <li key={r.id} className="flex flex-wrap gap-2 px-5 py-3">
                <input
                  aria-label="Name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="h-9 min-w-40 flex-1 rounded-control border border-border-strong px-2 text-small"
                />
                <div className="w-40">
                  <Select
                    aria-label="Role"
                    className="h-9"
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  >
                    {opts(respondentRoles)}
                  </Select>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={draft.name.trim().length < 2}
                  onClick={async () => {
                    if (await post({ type: "respondent-update", id: r.id, ...draft }, "Saved"))
                      setEditing(null);
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </li>
            ) : (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-small">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-ink-900">{r.name}</span> · {r.role}
                  {r.permission && (
                    <span className="block text-caption text-ink-500">{r.permission}</span>
                  )}
                </span>
                {edit && !locked && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit ${r.name}`}
                      onClick={() => {
                        setDraft({ name: r.name, role: r.role, permission: r.permission });
                        setEditing(r.id);
                      }}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${r.name}`}
                      onClick={() => post({ type: "respondent-remove", id: r.id }, "Removed")}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </li>
            ),
          )}
        </ul>
        {edit && !locked && (
          <div className="flex flex-wrap gap-2 border-t border-border p-4">
            <input
              aria-label="Name"
              placeholder="Add someone else who is present"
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
                {opts(respondentRoles.filter((r) => r !== "Participant"))}
              </Select>
            </div>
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
      </FCard>

      <FCard
        icon={ClipboardCheck}
        title="Consent"
        sub="Given or not given. Only the first one is needed to go ahead. Changes save as you make them."
      >
        <ul className="flex flex-col gap-5">
          {consentKeys.map((k) => {
            const given = consentValue(a, k) === "Obtained";
            return (
              <li key={k} className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-small font-semibold text-ink-900">{consentTitles[k]}</p>
                  <p className="text-caption text-ink-500">{consentNote[k]}</p>
                </div>
                <span className="flex items-center gap-3 text-small text-ink-700">
                  {given ? "Given" : "Not given"}
                  <Switch
                    on={given}
                    label={`${consentTitles[k]} consent`}
                    disabled={!edit || locked}
                    onToggle={() =>
                      post(
                        { type: "consent", key: k, state: given ? "Pending" : "Obtained" },
                        `${consentTitles[k]} ${given ? "not given" : "given"}`,
                      )
                    }
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </FCard>

      <FCard
        icon={ShieldAlert}
        title="Safety screen"
        sub="A concern goes to the Clinical Lead to review. It is an operational flag, not a diagnosis. Saves as you change it."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Outcome of the screen">
            <Select
              aria-label="Safety screen"
              disabled={!edit || locked}
              value={risk.risk}
              onChange={(e) => {
                setRisk({ ...risk, risk: e.target.value });
                void post(
                  { ...planOf(a), ...risk, risk: e.target.value },
                  "Safety screen saved",
                  e.target.value === "Concern" || e.target.value === "Escalated"
                    ? "A Clinical Lead review task was raised"
                    : undefined,
                );
              }}
            >
              {opts(riskReviews)}
            </Select>
          </Field>
          <Field label="Note">
            <input
              className={inputClass}
              disabled={!edit || locked}
              value={risk.riskNote}
              onChange={(e) => setRisk({ ...risk, riskNote: e.target.value })}
              onBlur={() => {
                if (risk.riskNote !== a.riskNote)
                  void post({ ...planOf(a), ...risk }, "Note saved");
              }}
            />
          </Field>
        </div>
      </FCard>

      <FCard
        icon={FlaskConical}
        title="Purpose and template"
        sub="Chosen from the discipline and setting. Change it only if it is wrong. Saves as you change it."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Purpose">
            <Select
              aria-label="Purpose"
              disabled={!edit || locked}
              value={plan.purpose}
              onChange={(e) => {
                const next = { ...plan, purpose: e.target.value };
                setPlan(next);
                void post({ ...planOf(a), ...next }, "Saved");
              }}
            >
              {opts(purposes)}
            </Select>
          </Field>
          <Field label="Where">
            <Select
              aria-label="Where"
              disabled={!edit || locked}
              value={plan.mode}
              onChange={(e) => {
                const next = { ...plan, mode: e.target.value };
                setPlan(next);
                void post({ ...planOf(a), ...next }, "Saved");
              }}
            >
              {opts(modes)}
            </Select>
          </Field>
          <Field label="Template">
            <Select
              aria-label="Template"
              disabled={!edit || locked}
              value={plan.templateId}
              onChange={(e) => {
                const next = { ...plan, templateId: e.target.value };
                setPlan(next);
                void post({ ...planOf(a), ...next }, "Saved");
              }}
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
