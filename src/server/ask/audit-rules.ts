import "server-only";
import { ObjectId } from "mongodb";
import { generateJson } from "@/lib/ai/engine";
import { rethrowDisabled } from "@/lib/ai/types";
import {
  RULE_TEAMS,
  type AuditRuleDraft,
  type AuditRuleDto,
  type AuditRuleInput,
  type AuditRulesOverview,
  type EffectiveRule,
  type RuleSeverity,
} from "@/lib/ask/audit-rules";
import { isSuperAdmin } from "@/lib/permissions/can";
import { collections } from "../db";
import { UserFacingError } from "../http";
import { audit } from "../live";
import type { UserDoc } from "../models";
import { can } from "../permissions";
import {
  AUDIT_TEMPLATES,
  LEAD_OWNER,
  canReadAudits,
  effectiveRules,
  policyTitles,
  rulesCol,
  type CheckDef,
} from "./audit-job";

/*
 * Managing the operations audit rules. Rules are settings over fixed templates, so a rule can
 * only ever ask for something a template knows how to check safely. Every change is versioned and
 * written to the audit trail, and takes effect from the next run. The assistant can draft a rule
 * from a sentence, but only a person saves it.
 */

/** The Super Admin, and whoever manages operations settings and workflow rules. */
export const canManageAuditRules = (u: UserDoc) =>
  u.role === "admin" && (isSuperAdmin(u.staffRoles) || can(u, "operations.manage"));

const owners = () => [...RULE_TEAMS, LEAD_OWNER];
const SEVERITIES: readonly RuleSeverity[] = ["high", "medium", "low"];

function toDto(r: EffectiveRule<CheckDef>, titles: Map<string, string>): AuditRuleDto {
  const t = r.template;
  return {
    id: r.id,
    template: t.id,
    name: r.name,
    hint: r.hint,
    title: r.title,
    standard: r.standard,
    enabled: r.enabled,
    limit: r.limit,
    unit: t.unit,
    limitLabel: t.limitLabel,
    min: t.min,
    max: t.max,
    defaultLimit: t.limit,
    severity: r.severity,
    owner: r.owner,
    policyId: r.policyId,
    policyTitle: (r.policyId && titles.get(r.policyId)) || null,
    builtIn: r.builtIn,
    deleted: r.deleted,
    edited: r.edited,
    fromAi: r.fromAi,
    version: r.version,
    updatedBy: r.updatedBy,
    updatedAt: r.updatedAt,
  };
}

async function approvedPolicies() {
  const { db } = await collections();
  const rows = await db
    .collection<{ policyId: ObjectId; title: string; status: string }>("policyVersions")
    .find({ status: "approved" }, { projection: { policyId: 1, title: 1 } })
    .sort({ title: 1 })
    .toArray();
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    const id = r.policyId.toHexString();
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, title: r.title }];
  });
}

export async function auditRulesOverview(u: UserDoc): Promise<AuditRulesOverview> {
  if (!canReadAudits(u))
    throw new UserFacingError("You don't have access to the operations audit.", 400);
  const [rules, policies] = await Promise.all([effectiveRules(), approvedPolicies()]);
  const titles = await policyTitles(rules.map((r) => r.policyId));
  return {
    canManage: canManageAuditRules(u),
    rules: rules.map((r) => toDto(r, titles)),
    templates: AUDIT_TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name(t.limit),
      what: t.what,
      unit: t.unit,
      limitLabel: t.limitLabel,
      limit: t.limit,
      min: t.min,
      max: t.max,
    })),
    policies,
    owners: owners(),
  };
}

function mustManage(u: UserDoc) {
  if (!canManageAuditRules(u))
    throw new UserFacingError(
      "Only the Super Admin or an operations manager can change audit rules.",
      400,
    );
}

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Checks a rule from the screen and returns it in stored form. */
function validate(input: AuditRuleInput, existing: EffectiveRule<CheckDef> | undefined) {
  const t = AUDIT_TEMPLATES.find((x) => x.id === (existing?.template.id ?? input.template));
  if (!t) throw new UserFacingError("Choose what the rule checks.");
  if (existing && input.template !== existing.template.id)
    throw new UserFacingError("A saved rule keeps what it checks. Add a new rule instead.");
  const limit = Number(input.limit);
  if (!Number.isFinite(limit) || !Number.isInteger(limit) || limit < t.min || limit > t.max)
    throw new UserFacingError(
      `${t.limitLabel} must be a whole number from ${t.min} to ${t.max} ${t.unit}.`,
    );
  if (input.severity !== null && !SEVERITIES.includes(input.severity))
    throw new UserFacingError("Choose a priority.");
  const owner = input.owner ? clean(input.owner, 60) : null;
  if (owner && !owners().includes(owner))
    throw new UserFacingError("Choose an owner from the list.");
  const policyId = input.policyId && /^[a-f0-9]{24}$/.test(input.policyId) ? input.policyId : null;
  const name = clean(input.name, 80);
  const hint = clean(input.hint, 200);
  return {
    t,
    fields: {
      template: t.id,
      // A name or line that matches the template's own wording is left to follow the number.
      name: name && name !== t.name(limit) ? name : null,
      // The same for the line, also when it is the old default and only the number changed.
      hint:
        hint && hint !== t.hint(limit) && !(existing && hint === t.hint(existing.limit))
          ? hint
          : null,
      enabled: Boolean(input.enabled),
      limit,
      severity: input.severity,
      owner,
      policyId,
    },
  };
}

export async function saveAuditRule(u: UserDoc, input: AuditRuleInput) {
  mustManage(u);
  const rules = await effectiveRules();
  const existing = input.id ? rules.find((r) => r.id === input.id) : undefined;
  if (input.id && !existing) throw new UserFacingError("That rule no longer exists.", 404);
  const { t, fields } = validate(input, existing);
  const col = await rulesCol();
  const now = new Date();
  const id = existing?.id ?? `custom-${new ObjectId().toHexString()}`;
  await col.updateOne(
    { _id: id },
    {
      $set: { ...fields, deleted: false, updatedBy: u.name, updatedAt: now },
      $setOnInsert: {
        builtIn: id === t.id,
        fromAi: Boolean(input.fromAi),
        createdBy: u.name,
        createdAt: now,
      },
      $inc: { version: 1 },
    },
    { upsert: true },
  );
  const shown = fields.name ?? t.name(fields.limit);
  await audit(
    u,
    existing
      ? `Changed audit rule "${shown}" (${fields.enabled ? "on" : "off"}, ${fields.limit} ${t.unit})`
      : `Added audit rule "${shown}"${input.fromAi ? " from an AI draft" : ""}`,
    null,
  );
  return { id };
}

export async function setAuditRuleEnabled(u: UserDoc, id: string, enabled: boolean) {
  mustManage(u);
  const r = (await effectiveRules()).find((x) => x.id === id);
  if (!r) throw new UserFacingError("That rule no longer exists.", 404);
  await saveAuditRule(u, {
    id,
    template: r.template.id,
    name: r.name,
    hint: r.hint,
    enabled,
    limit: r.limit,
    severity: r.severity,
    owner: r.owner,
    policyId: r.policyId,
  });
}

/** Removes a rule from the audit. It stays listed under Removed, so it can be restored. */
export async function removeAuditRule(u: UserDoc, id: string) {
  mustManage(u);
  const r = (await effectiveRules()).find((x) => x.id === id);
  if (!r) throw new UserFacingError("That rule no longer exists.", 404);
  const col = await rulesCol();
  const now = new Date();
  await col.updateOne(
    { _id: id },
    {
      $set: {
        deleted: true,
        updatedBy: u.name,
        updatedAt: now,
        template: r.template.id,
        enabled: r.enabled,
        limit: r.limit,
        name: r.edited || !r.builtIn ? r.name : null,
        hint: r.edited || !r.builtIn ? r.hint : null,
        severity: r.severity,
        owner: r.owner,
        policyId: r.policyId,
      },
      $setOnInsert: { builtIn: r.builtIn, fromAi: false, createdBy: u.name, createdAt: now },
      $inc: { version: 1 },
    },
    { upsert: true },
  );
  await audit(u, `Removed audit rule "${r.name}"`, null);
}

/**
 * Puts a rule back. A built-in rule returns to its default settings; an added one comes back as it
 * was when it was removed.
 */
export async function restoreAuditRule(u: UserDoc, id: string) {
  mustManage(u);
  const r = (await effectiveRules()).find((x) => x.id === id);
  if (!r) throw new UserFacingError("That rule no longer exists.", 404);
  const col = await rulesCol();
  if (r.builtIn) await col.deleteOne({ _id: id });
  else
    await col.updateOne(
      { _id: id },
      { $set: { deleted: false, updatedBy: u.name, updatedAt: new Date() }, $inc: { version: 1 } },
    );
  await audit(
    u,
    r.builtIn
      ? `Reset audit rule "${r.template.name(r.template.limit)}" to its default`
      : `Restored audit rule "${r.name}"`,
    null,
  );
}

/**
 * Drafts a rule from a sentence. The model may only choose one of the templates and a number in
 * its range; anything it can't express that way comes back as "doesn't fit", with the reason.
 */
export async function draftAuditRule(u: UserDoc, text: string): Promise<AuditRuleDraft> {
  mustManage(u);
  const ask = clean(text, 400);
  if (ask.length < 8) throw new UserFacingError("Describe the rule in a sentence.");
  const [policies] = await Promise.all([approvedPolicies()]);
  const catalogue = AUDIT_TEMPLATES.map((t) => ({
    id: t.id,
    checks: t.what,
    number: `${t.limitLabel} (${t.unit}), default ${t.limit}, allowed ${t.min} to ${t.max}`,
  }));
  let out: { text: string };
  try {
    out = await generateJson("operations-audit-rule", {
      system:
        "You turn a manager's sentence into ONE operations audit rule for a therapy practice. A rule is exactly one template from the catalogue plus settings. Choose the template whose 'checks' matches the request; set number within its allowed range (convert weeks to days, days to hours when the unit is hours). severity: 'auto' unless the person asks for a priority (high, medium, or 'low' for review). owner: '' (from the record) unless they name a team or role; then use one of the owners exactly. policy: the id of a listed policy only if they name it or it clearly governs the rule, else ''. name: a short plain title (max 6 words). hint: one sentence saying what it flags, using the number. If the request needs something no template checks (other record types, other conditions, or filters such as one discipline or one therapist), set fits false, template '' and explain briefly in reason what can't be done and the closest template. reason: one short sentence. Australian English. Never invent templates or owners.",
      user: JSON.stringify({ request: ask, catalogue, owners: owners(), policies }),
      schema: {
        type: "object",
        additionalProperties: false,
        required: [
          "fits",
          "template",
          "number",
          "severity",
          "owner",
          "policy",
          "name",
          "hint",
          "reason",
        ],
        properties: {
          fits: { type: "boolean" },
          template: { type: "string" },
          number: { type: "number" },
          severity: { type: "string" },
          owner: { type: "string" },
          policy: { type: "string" },
          name: { type: "string" },
          hint: { type: "string" },
          reason: { type: "string" },
        },
      } as never,
      schemaName: "audit_rule",
      maxTokens: 500,
    });
  } catch (e) {
    rethrowDisabled(e);
    throw new UserFacingError(
      "The rule couldn't be drafted right now. Add it by hand instead.",
      409,
    );
  }
  const r = JSON.parse(out.text) as {
    fits?: boolean;
    template?: string;
    number?: number;
    severity?: string;
    owner?: string;
    policy?: string;
    name?: string;
    hint?: string;
    reason?: string;
  };
  const reason = clean(r.reason, 240);
  const t = AUDIT_TEMPLATES.find((x) => x.id === r.template);
  if (!r.fits || !t)
    return {
      fits: false,
      reason:
        reason || "That can't be built from the checks Medisense has. Try one of the examples.",
      rule: null,
    };
  const n = Math.round(Number(r.number));
  const limit = Number.isFinite(n) ? Math.min(t.max, Math.max(t.min, n)) : t.limit;
  const sev = SEVERITIES.find((x) => x === r.severity) ?? null;
  const owner = owners().find((o) => o.toLowerCase() === clean(r.owner, 60).toLowerCase()) ?? null;
  const policyId = policies.some((p) => p.id === r.policy) ? (r.policy ?? null) : null;
  return {
    fits: true,
    reason:
      limit !== n && Number.isFinite(n)
        ? `${reason} The number was kept within ${t.min} to ${t.max} ${t.unit}.`.trim()
        : reason,
    rule: {
      template: t.id,
      name: clean(r.name, 80) || t.name(limit),
      hint: clean(r.hint, 200) || t.hint(limit),
      enabled: true,
      limit,
      severity: sev,
      owner,
      policyId,
      fromAi: true,
    },
  };
}
