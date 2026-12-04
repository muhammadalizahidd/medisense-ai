/*
 * Operations audit rules. Each kind of check is a template with one number (hours, days or a
 * score). A rule is a template plus its settings: that number, a fixed priority or owner, a name,
 * a linked policy, and whether it is on. The built-in rules start as the templates' defaults and a
 * Super Admin or operations manager can change, add, turn off or remove them. Shared by the
 * server and the rules screen, so nothing here touches the database.
 */

export type RuleSeverity = "high" | "medium" | "low";
export type RuleUnit = "hours" | "days" | "score";

/** What a rule needs from its template. */
export type RuleTemplate = {
  id: string;
  unit: RuleUnit;
  limit: number;
  min: number;
  max: number;
  limitLabel: string;
  name: (n: number) => string;
  hint: (n: number) => string;
  title: (n: number) => string;
  standard: (n: number) => string;
  what: string;
};

/** A rule as stored. Built-in rules use their template's id; a stored one is an edit. */
export type StoredRule = {
  _id: string;
  template: string;
  name: string | null;
  hint: string | null;
  enabled: boolean;
  limit: number;
  severity: RuleSeverity | null;
  owner: string | null;
  policyId: string | null;
  builtIn: boolean;
  deleted: boolean;
  fromAi: boolean;
  version: number;
  createdBy: string;
  createdAt: Date;
  updatedBy: string;
  updatedAt: Date;
};

export type EffectiveRule<T extends RuleTemplate = RuleTemplate> = {
  id: string;
  template: T;
  name: string;
  hint: string;
  title: string;
  standard: string;
  enabled: boolean;
  limit: number;
  severity: RuleSeverity | null;
  owner: string | null;
  policyId: string | null;
  builtIn: boolean;
  deleted: boolean;
  /** A built-in rule that differs from its default. */
  edited: boolean;
  fromAi: boolean;
  version: number;
  updatedBy: string | null;
  updatedAt: string | null;
};

const effective = <T extends RuleTemplate>(
  t: T,
  doc: StoredRule | undefined,
  id: string,
): EffectiveRule<T> => {
  const limit = doc ? Math.min(t.max, Math.max(t.min, doc.limit)) : t.limit;
  return {
    id,
    template: t,
    name: doc?.name?.trim() || t.name(limit),
    hint: doc?.hint?.trim() || t.hint(limit),
    title: t.title(limit),
    standard: t.standard(limit),
    enabled: doc ? doc.enabled : true,
    limit,
    severity: doc?.severity ?? null,
    owner: doc?.owner?.trim() || null,
    policyId: doc?.policyId ?? null,
    builtIn: id === t.id,
    deleted: doc?.deleted ?? false,
    edited: Boolean(doc && id === t.id),
    fromAi: doc?.fromAi ?? false,
    version: doc?.version ?? 0,
    updatedBy: doc?.updatedBy ?? null,
    updatedAt: doc ? doc.updatedAt.toISOString() : null,
  };
};

/**
 * Every rule: one per template (its default, or the stored edit of it), then the added ones in
 * the order they were made. Removed rules are included and marked, so they can be restored.
 */
export function mergeRules<T extends RuleTemplate>(
  templates: readonly T[],
  docs: readonly StoredRule[],
): EffectiveRule<T>[] {
  const byId = new Map(docs.map((d) => [d._id, d]));
  const builtIn = templates.map((t) => effective(t, byId.get(t.id), t.id));
  const added = docs
    .filter((d) => !d.builtIn && !templates.some((t) => t.id === d._id))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .flatMap((d) => {
      const t = templates.find((x) => x.id === d.template);
      return t ? [effective(t, d, d._id)] : [];
    });
  return [...builtIn, ...added];
}

type RawFinding = { key: string; severity: RuleSeverity; owner?: string };

/**
 * A template's findings as this rule reports them: under the rule's own id (so two rules over the
 * same records keep separate findings), with the rule's fixed priority and owner when it has them.
 */
export function applyRule<F extends RawFinding>(
  rule: Pick<EffectiveRule, "id" | "severity" | "owner">,
  findings: readonly F[],
): (F & { check: string })[] {
  return findings.map((f) => ({
    ...f,
    key: f.key.replace(/^[^:]+:/, `${rule.id}:`),
    check: rule.id,
    severity: rule.severity ?? f.severity,
    owner: rule.owner ?? f.owner,
  }));
}

export const unitLabel = (unit: RuleUnit, n: number) =>
  unit === "score"
    ? `score ${n}`
    : `${n} ${unit === "hours" ? "hour" : "day"}${n === 1 ? "" : "s"}`;

export const severityLabel: Record<RuleSeverity, string> = {
  high: "High",
  medium: "Medium",
  low: "Review",
};

/** Teams a rule can send its findings to, besides "from the record" (the server adds the lead role). */
export const RULE_TEAMS = [
  "Intake team",
  "Scheduling team",
  "Operations team",
  "Finance team",
  "Payroll team",
  "HR team",
] as const;

export type AuditRuleDto = {
  id: string;
  template: string;
  name: string;
  hint: string;
  title: string;
  standard: string;
  enabled: boolean;
  limit: number;
  unit: RuleUnit;
  limitLabel: string;
  min: number;
  max: number;
  defaultLimit: number;
  severity: RuleSeverity | null;
  owner: string | null;
  policyId: string | null;
  policyTitle: string | null;
  builtIn: boolean;
  deleted: boolean;
  edited: boolean;
  fromAi: boolean;
  version: number;
  updatedBy: string | null;
  updatedAt: string | null;
};

export type AuditTemplateDto = {
  id: string;
  name: string;
  what: string;
  unit: RuleUnit;
  limitLabel: string;
  limit: number;
  min: number;
  max: number;
};

export type AuditRulesOverview = {
  canManage: boolean;
  rules: AuditRuleDto[];
  templates: AuditTemplateDto[];
  policies: { id: string; title: string }[];
  owners: string[];
};

/** What the rules screen sends to save a rule. No id adds a new one. */
export type AuditRuleInput = {
  id?: string;
  template: string;
  name: string;
  hint: string;
  enabled: boolean;
  limit: number;
  severity: RuleSeverity | null;
  owner: string | null;
  policyId: string | null;
  fromAi?: boolean;
};

/** A rule the assistant drafted from a sentence; nothing is saved until a person confirms it. */
export type AuditRuleDraft =
  | { fits: true; reason: string; rule: AuditRuleInput }
  | { fits: false; reason: string; rule: null };
