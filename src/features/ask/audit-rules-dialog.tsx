"use client";

import {
  ArrowLeft,
  BookOpen,
  Clock3,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SquarePlus,
  Trash2,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { AiOnly } from "@/components/ai/ai-switch";
import { AiMark } from "@/components/ai/marks";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import {
  severityLabel,
  unitLabel,
  type AuditRuleDraft,
  type AuditRuleDto,
  type AuditRuleInput,
  type AuditRulesOverview,
  type AuditTemplateDto,
  type RuleSeverity,
} from "@/lib/ask/audit-rules";
import { cn } from "@/lib/cn";
import { api, ApiError, useResource } from "@/lib/live/client";
import { ErrorNote, Skeleton } from "@/features/live/bits";
import { Choice, TextField } from "@/features/live/form-bits";
import { DictateButton } from "./dictate-button";

const ENDPOINT = "/api/care/audits/rules";

type Form = {
  id?: string;
  template: string;
  name: string;
  hint: string;
  enabled: boolean;
  limit: string;
  severity: RuleSeverity | null;
  owner: string;
  policyId: string;
  fromAi: boolean;
};

const PRIORITIES = ["Automatic", "High", "Medium", "Review"] as const;
type Priority = (typeof PRIORITIES)[number];
const toPriority = (s: RuleSeverity | null): Priority =>
  (s ? severityLabel[s] : "Automatic") as Priority;
const fromPriority = (p: Priority): RuleSeverity | null =>
  p === "High" ? "high" : p === "Medium" ? "medium" : p === "Review" ? "low" : null;

const EXAMPLES = [
  "Notes not signed after 24 hours are high priority",
  "Flag care plans 30 days past their review date for the clinical lead",
  "Warn about registration and checks 60 days before they expire",
];

const formFor = (r: AuditRuleDto): Form => ({
  id: r.id,
  template: r.template,
  name: r.name,
  hint: r.hint,
  enabled: r.enabled,
  limit: String(r.limit),
  severity: r.severity,
  owner: r.owner ?? "",
  policyId: r.policyId ?? "",
  fromAi: false,
});

const blankFor = (t: AuditTemplateDto): Form => ({
  template: t.id,
  name: "",
  hint: "",
  enabled: true,
  limit: String(t.limit),
  severity: null,
  owner: "",
  policyId: "",
  fromAi: false,
});

/**
 * The operations audit rules, in one centred dialog: the list with on/off switches, a form to
 * change or add a rule, and an assistant that drafts a rule from a sentence for a person to check.
 */
export function AuditRulesDialog({
  onClose,
  onRunNow,
}: {
  onClose: () => void;
  onRunNow: () => void;
}) {
  const r = useResource<AuditRulesOverview>(ENDPOINT);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AuditRuleDto | null>(null);
  const [changed, setChanged] = useState(false);

  const data = r.data;
  const editing = form?.id ? data?.rules.find((x) => x.id === form.id) : undefined;

  async function post(body: unknown, done: string, key: string) {
    setBusy(key);
    try {
      await api(ENDPOINT, { body });
      toast(done);
      setChanged(true);
      r.reload();
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't save.", { tone: "error" });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!form) return;
    const rule: AuditRuleInput = {
      id: form.id,
      template: form.template,
      name: form.name,
      hint: form.hint,
      enabled: form.enabled,
      limit: Number(form.limit),
      severity: form.severity,
      owner: form.owner || null,
      policyId: form.policyId || null,
      fromAi: form.fromAi,
    };
    const ok = await post(
      { action: "save", rule },
      form.id
        ? "Rule saved. It applies from the next run."
        : "Rule added. It applies from the next run.",
      "save",
    );
    if (ok) setForm(null);
  }

  const title = form ? (form.id ? "Edit rule" : "New rule") : "Audit rules";
  const description = form
    ? "Rules check records; they never change anything themselves."
    : "What the operations audit looks for. Turn rules on or off, change their numbers, or add your own.";

  return (
    <>
      <Dialog
        title={title}
        description={description}
        onRequestClose={onClose}
        actions={
          form ? (
            <Button size="sm" variant="ghost" onClick={() => setForm(null)}>
              <ArrowLeft className="size-4" aria-hidden="true" /> All rules
            </Button>
          ) : data?.canManage ? (
            <Button
              size="sm"
              onClick={() => data.templates[0] && setForm(blankFor(data.templates[0]))}
            >
              <Plus className="size-4" aria-hidden="true" /> Add rule
            </Button>
          ) : null
        }
        footer={
          form ? (
            <div className="flex w-full items-center justify-end gap-2">
              <Button onClick={() => setForm(null)}>Cancel</Button>
              <Button variant="primary" loading={busy === "save"} onClick={save}>
                Save rule
              </Button>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-caption text-ink-500">
                <Clock3 className="size-4 text-accent" aria-hidden="true" />
                Rules run every morning at 6 am and on Run now. Changes apply from the next run.
              </p>
              <Button variant={changed ? "primary" : "secondary"} onClick={onRunNow}>
                <Play className="size-4" aria-hidden="true" /> Run now
              </Button>
            </div>
          )
        }
      >
        {r.error && !data ? (
          <ErrorNote message={r.error} onRetry={r.reload} />
        ) : !data ? (
          <Skeleton className="h-96" />
        ) : form ? (
          <RuleForm form={form} setForm={setForm} data={data} existing={editing} />
        ) : (
          <div className="flex flex-col gap-5">
            {data.canManage && (
              <AiOnly>
                <DraftBox
                  data={data}
                  onUse={(rule) =>
                    setForm({
                      template: rule.template,
                      name: rule.name,
                      hint: rule.hint,
                      enabled: true,
                      limit: String(rule.limit),
                      severity: rule.severity,
                      owner: rule.owner ?? "",
                      policyId: rule.policyId ?? "",
                      fromAi: true,
                    })
                  }
                />
              </AiOnly>
            )}
            <RuleList
              data={data}
              busy={busy}
              onEdit={(x) => setForm(formFor(x))}
              onToggle={(x) =>
                post(
                  { action: "toggle", id: x.id, enabled: !x.enabled },
                  `${x.name} turned ${x.enabled ? "off" : "on"}.`,
                  `toggle-${x.id}`,
                )
              }
              onRemove={setRemoving}
              onRestore={(x) =>
                post(
                  { action: "restore", id: x.id },
                  x.builtIn
                    ? `${x.name} is back with its default settings.`
                    : `${x.name} restored.`,
                  `restore-${x.id}`,
                )
              }
            />
          </div>
        )}
      </Dialog>
      {removing && (
        <ConfirmDialog
          title={`Remove "${removing.name}"?`}
          confirmLabel="Remove rule"
          danger
          busy={busy === "remove"}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const ok = await post(
              { action: "remove", id: removing.id },
              `${removing.name} removed. Restore it from Removed rules at any time.`,
              "remove",
            );
            if (ok) setRemoving(null);
          }}
        >
          The audit stops checking this from the next run. Earlier runs keep their findings, and you
          can restore the rule later.
        </ConfirmDialog>
      )}
    </>
  );
}

/** Write a rule in a sentence; the assistant fills in the form for you to check and save. */
function DraftBox({
  data,
  onUse,
}: {
  data: AuditRulesOverview;
  onUse: (rule: AuditRuleInput) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<AuditRuleDraft | null>(null);

  async function run(q: string) {
    if (q.trim().length < 8) return;
    setBusy(true);
    setDraft(null);
    try {
      const out = await api<{ draft: AuditRuleDraft }>(ENDPOINT, {
        body: { action: "draft", text: q },
      });
      setDraft(out.draft);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The rule couldn't be drafted.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const t = draft?.rule ? data.templates.find((x) => x.id === draft.rule?.template) : undefined;
  const policy = draft?.rule?.policyId
    ? data.policies.find((p) => p.id === draft.rule?.policyId)?.title
    : null;

  return (
    <section className="rounded-card p-5 surface-draft">
      <AiMark source="Built only from the rule types below · you confirm before it's saved">
        Describe a rule · AI drafts it
      </AiMark>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Flag referrals that haven't moved for 3 days for the intake team"
          aria-label="Describe a rule"
          className={cn(inputClass, "bg-surface")}
        />
        <DictateButton value={text} onChange={setText} />
        <Button type="submit" variant="primary" loading={busy} disabled={text.trim().length < 8}>
          Draft rule
        </Button>
      </form>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {EXAMPLES.map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy}
            onClick={() => {
              setText(q);
              void run(q);
            }}
            className="cursor-pointer rounded-full border border-border-strong bg-surface px-3 py-1.5 text-caption font-semibold text-ink-700 transition-colors duration-140 hover:border-accent-fill hover:bg-accent-tint hover:text-accent disabled:opacity-60"
          >
            {q}
          </button>
        ))}
      </div>
      {busy && (
        <p role="status" className="mt-3 h-1 overflow-hidden rounded-full bg-sunken">
          <span className="block h-full w-1/3 animate-pulse rounded-full bg-accent-fill" />
          <span className="sr-only">Drafting the rule…</span>
        </p>
      )}
      {draft && !draft.fits && (
        <p className="mt-4 rounded-control border border-watch bg-watch-bg px-3.5 py-2.5 text-small text-ink-900">
          {draft.reason}
        </p>
      )}
      {draft?.fits && t && (
        <div className="mt-4 rounded-card border border-border bg-surface p-4">
          <p className="label-caps text-ink-500">Drafted rule</p>
          <p className="mt-1 text-section font-semibold text-ink-900">{draft.rule.name}</p>
          <p className="text-small text-ink-700">{draft.rule.hint}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Chip label="Checks" value={t.name} />
            <Chip label={t.limitLabel} value={unitLabel(t.unit, draft.rule.limit)} />
            <Chip label="Priority" value={toPriority(draft.rule.severity)} />
            <Chip label="Owner" value={draft.rule.owner ?? "From the record"} />
            {policy && <Chip label="Policy" value={policy} />}
          </div>
          {draft.reason && <p className="mt-3 text-caption text-ink-500">{draft.reason}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => onUse(draft.rule)}>
              Review and save
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Discard
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-tag border border-border-strong bg-surface px-2 py-1 text-caption text-ink-700">
      <span className="text-ink-500">{label}</span>
      <span className="font-semibold text-ink-900">{value}</span>
    </span>
  );
}

function RuleList({
  data,
  busy,
  onEdit,
  onToggle,
  onRemove,
  onRestore,
}: {
  data: AuditRulesOverview;
  busy: string | null;
  onEdit: (r: AuditRuleDto) => void;
  onToggle: (r: AuditRuleDto) => void;
  onRemove: (r: AuditRuleDto) => void;
  onRestore: (r: AuditRuleDto) => void;
}) {
  const live = data.rules.filter((r) => !r.deleted);
  const removed = data.rules.filter((r) => r.deleted);
  const on = live.filter((r) => r.enabled).length;
  const manage = data.canManage;
  return (
    <>
      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-section font-semibold text-ink-900">
              Rules
              <Tag tone="outline">Rule</Tag>
            </h3>
            <p className="text-caption text-ink-500">
              {on} on · {live.length - on} off
              {manage ? "" : " · Only the Super Admin or an operations manager can change them."}
            </p>
          </div>
        </header>
        <div
          role="row"
          className="hidden grid-cols-[3rem_minmax(0,1fr)_9rem_7rem_10rem_5rem] items-center gap-3 border-b border-border bg-sunken px-5 py-2 md:grid"
        >
          {["On", "Rule", "Setting", "Priority", "Owner", ""].map((h) => (
            <span key={h} role="columnheader" className="label-caps text-ink-500">
              {h}
            </span>
          ))}
        </div>
        <ul className="divide-y divide-border">
          {live.map((r) => (
            <li
              key={r.id}
              className={cn(
                "grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3.5 md:grid-cols-[3rem_minmax(0,1fr)_9rem_7rem_10rem_5rem]",
                !r.enabled && "bg-sunken/60",
              )}
            >
              <Switch
                on={r.enabled}
                label={`${r.name} ${r.enabled ? "on" : "off"}`}
                disabled={!manage || busy === `toggle-${r.id}`}
                onToggle={() => onToggle(r)}
              />
              <div className={cn("min-w-0", !r.enabled && "opacity-60")}>
                <p className="flex flex-wrap items-center gap-1.5 text-small font-semibold text-ink-900">
                  {r.name}
                  {!r.builtIn && <Tag tone="available">Added</Tag>}
                  {r.edited && <Tag tone="outline">Changed</Tag>}
                  {r.fromAi && <Tag tone="outline">From AI draft</Tag>}
                </p>
                <p className="text-caption text-ink-500">{r.hint}</p>
                {r.policyTitle && (
                  <p className="mt-1 inline-flex items-center gap-1.5 rounded-tag bg-accent-tint px-2 py-0.5 text-caption font-semibold text-accent">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    {r.policyTitle}
                  </p>
                )}
              </div>
              <span className="hidden text-small text-ink-900 tabular-nums md:block">
                {unitLabel(r.unit, r.limit)}
                {r.limit !== r.defaultLimit && (
                  <span className="block text-caption text-ink-500">
                    Default {unitLabel(r.unit, r.defaultLimit)}
                  </span>
                )}
              </span>
              <span className="hidden md:block">
                {r.severity ? (
                  <Tag
                    tone={
                      r.severity === "high" ? "over" : r.severity === "medium" ? "watch" : "neutral"
                    }
                  >
                    {severityLabel[r.severity]}
                  </Tag>
                ) : (
                  <span className="text-caption text-ink-500">Automatic</span>
                )}
              </span>
              <span className="hidden min-w-0 items-center gap-1.5 text-caption text-ink-700 md:flex">
                <UserRound className="size-3.5 flex-none text-ink-500" aria-hidden="true" />
                <span className="truncate">{r.owner ?? "From the record"}</span>
              </span>
              <span className="flex justify-end gap-1">
                <IconAction label={`Edit ${r.name}`} disabled={!manage} onClick={() => onEdit(r)}>
                  <Pencil className="size-4" aria-hidden="true" />
                </IconAction>
                <IconAction
                  label={`Remove ${r.name}`}
                  danger
                  disabled={!manage}
                  onClick={() => onRemove(r)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </IconAction>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {removed.length > 0 && (
        <section className="overflow-hidden rounded-card border border-dashed border-border-strong bg-surface">
          <header className="border-b border-border px-5 py-3">
            <h3 className="text-small font-semibold text-ink-900">Removed rules</h3>
            <p className="text-caption text-ink-500">Not checked. Restore one to check it again.</p>
          </header>
          <ul className="divide-y divide-border">
            {removed.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-small font-semibold text-ink-700">{r.name}</p>
                  <p className="truncate text-caption text-ink-500">{r.hint}</p>
                </div>
                {manage && (
                  <Button
                    size="sm"
                    loading={busy === `restore-${r.id}`}
                    onClick={() => onRestore(r)}
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {r.builtIn ? "Restore default" : "Restore"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function IconAction({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-8 cursor-pointer items-center justify-center rounded-control text-ink-500 transition-colors duration-140 disabled:cursor-not-allowed disabled:opacity-40",
        danger ? "hover:bg-over-bg hover:text-over" : "hover:bg-accent-tint hover:text-accent",
      )}
    >
      {children}
    </button>
  );
}

function RuleForm({
  form,
  setForm,
  data,
  existing,
}: {
  form: Form;
  setForm: (f: Form) => void;
  data: AuditRulesOverview;
  existing: AuditRuleDto | undefined;
}) {
  const t = data.templates.find((x) => x.id === form.template) ?? data.templates[0];
  if (!t) return null;
  const n = Number(form.limit);
  const bad = !Number.isInteger(n) || n < t.min || n > t.max;
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  return (
    <div className="flex flex-col gap-5">
      {form.fromAi && (
        <div className="rounded-card px-4 py-3 surface-draft">
          <AiMark source="Check every setting before saving">AI draft</AiMark>
        </div>
      )}
      {existing?.builtIn && (
        <p className="flex items-center gap-2 rounded-control bg-sunken px-3.5 py-2.5 text-caption text-ink-700">
          <SquarePlus className="size-4 flex-none text-ink-500" aria-hidden="true" />A built-in
          rule. Remove it and choose Restore default to go back to its original settings.
        </p>
      )}

      <section className="rounded-card border border-border bg-surface p-5">
        <h3 className="text-section font-semibold text-ink-900">What it checks</h3>
        <div className="mt-3 flex flex-col gap-1.5">
          <span className="text-caption font-semibold text-ink-700">Rule type</span>
          <Select
            aria-label="Rule type"
            value={form.template}
            disabled={Boolean(form.id)}
            onChange={(e) => {
              const next = data.templates.find((x) => x.id === e.target.value);
              if (next) set({ template: next.id, limit: String(next.limit) });
            }}
          >
            {data.templates.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
          <p className="rounded-control bg-sunken px-3 py-2 text-caption text-ink-700">{t.what}</p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <TextField
            label="Name"
            value={form.name}
            onChange={(v) => set({ name: v })}
            placeholder={t.name}
          />
          <TextField
            label="What it flags"
            value={form.hint}
            onChange={(v) => set({ hint: v })}
            placeholder="Written from the number if left empty"
          />
        </div>
      </section>

      <section className="rounded-card border border-border bg-surface p-5">
        <h3 className="text-section font-semibold text-ink-900">Settings</h3>
        <div className="mt-3 grid gap-5 md:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-caption font-semibold text-ink-700">{t.limitLabel}</span>
            <span className="relative">
              <input
                type="number"
                inputMode="numeric"
                min={t.min}
                max={t.max}
                value={form.limit}
                aria-invalid={bad}
                onChange={(e) => set({ limit: e.target.value })}
                className={cn(inputClass, "pr-16 tabular-nums", bad && "border-over")}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-small text-ink-500">
                {t.unit === "score" ? "score" : t.unit}
              </span>
            </span>
            <span className={cn("text-caption", bad ? "font-medium text-over" : "text-ink-500")}>
              From {t.min} to {t.max}. Default {unitLabel(t.unit, t.limit)}.
            </span>
          </label>
          <Choice<Priority>
            label="Priority"
            options={PRIORITIES}
            value={toPriority(form.severity)}
            onChange={(p) => set({ severity: fromPriority(p) })}
            hint="Automatic lets older or riskier items rise to High on their own."
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-semibold text-ink-700">Owner</span>
            <Select
              aria-label="Owner"
              value={form.owner}
              onChange={(e) => set({ owner: e.target.value })}
            >
              <option value="">From the record (therapist, assignee)</option>
              {data.owners.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-semibold text-ink-700">Linked policy</span>
            <Select
              aria-label="Linked policy"
              value={form.policyId}
              onChange={(e) => set({ policyId: e.target.value })}
            >
              <option value="">No linked policy</option>
              {data.policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3 rounded-control border border-border px-4 py-3">
          <span>
            <span className="block text-small font-semibold text-ink-900">Rule is on</span>
            <span className="block text-caption text-ink-500">
              Off keeps the rule but skips it in the next runs.
            </span>
          </span>
          <Switch
            on={form.enabled}
            label="Rule is on"
            onToggle={() => set({ enabled: !form.enabled })}
          />
        </div>
      </section>
    </div>
  );
}
