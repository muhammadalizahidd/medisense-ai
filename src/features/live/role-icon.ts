import {
  BadgeDollarSign,
  CalendarDays,
  type LucideIcon,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Wallet,
  Workflow,
} from "lucide-react";

/**
 * A role's icon, read from what it may do rather than its name, so a renamed or new role still
 * gets a fitting one. The first match wins: triage marks the clinical lead, and so on.
 */
export function roleIcon(permissions: readonly string[]): LucideIcon {
  const has = (p: string) => permissions.includes(p);
  if (has("referrals.triage")) return Stethoscope;
  if (has("operations.manage")) return Workflow;
  if (has("finance.approve")) return BadgeDollarSign;
  if (has("finance.work")) return Wallet;
  if (has("schedule.manage")) return CalendarDays;
  if (has("referrals.process")) return UserPlus;
  return ShieldCheck;
}
