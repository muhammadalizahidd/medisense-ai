import {
  changeCounts,
  closeOffTotals,
  firstName,
  missedCounts,
  needsYouToday,
  openAppRequests,
  openReferrals,
  openTexts,
  oversightCounts,
  pendingLeave,
  referralCounts,
  therapistOf,
} from "@/lib/admin-flow/derive";
import { seedFlow } from "@/lib/admin-flow/seed";
import { dayShort } from "@/lib/admin-flow/time";
import type { FlowState } from "@/lib/admin-flow/types";
import type { AnswerItem } from "./state";

type Result = { title: string; summary: string; items: AnswerItem[]; source: string };

const AREAS = [
  "today",
  "referrals",
  "changes",
  "missed",
  "closeoff",
  "leave",
  "oversight",
  "requests",
] as const;
export type AdminArea = (typeof AREAS)[number];
export const ADMIN_AREAS: readonly string[] = AREAS;

/**
 * The admin workflow's queues for Ask Medisense: what needs doing today, the referrals inbox,
 * change requests, missed visits, close-offs, leave and clinical oversight. Counts only and
 * statuses; never note text.
 */
export function adminWork(flow: FlowState | undefined, area: string | undefined): Result {
  const s = flow ?? seedFlow();
  const name = (id: string | null | undefined) => therapistOf(s, id)?.name ?? "—";
  switch (area as AdminArea | undefined) {
    case "referrals": {
      const c = referralCounts(s);
      return {
        title: "Referrals inbox",
        summary: `${c.open} open referrals: ${c.review} to review (${c.reviewNoOwner} with no owner), ${c.info} waiting on information, ${c.ready} ready to match a therapist, ${c.waitlisted} waitlisted.`,
        items: openReferrals(s).map((r) => ({
          label: `${r.first} ${r.last} · ${r.program}`,
          detail: `${r.stage.replace("-", " ")} · owner ${r.owner ?? "none"}`,
          href: `/care/referrals/${r.id}`,
        })),
        source: "Referrals inbox",
      };
    }
    case "changes": {
      const c = changeCounts(s);
      return {
        title: "Change requests",
        summary: `${c.new} new, ${c.waiting} waiting on the family, ${c.doneWeek} done this week. Admin answers within 1 business day.`,
        items: s.changes
          .filter((x) => x.status === "new" || x.status === "waiting")
          .map((x) => ({
            label: `${x.patient} · ${x.summary}`,
            detail: `${x.status === "new" ? "New" : "Waiting on family"} · from ${x.from.name}`,
            href: `/care/operations/changes?id=${x.id}`,
          })),
        source: "Change requests",
      };
    }
    case "missed": {
      const c = missedCounts(s);
      return {
        title: "Cancelled and did not attend",
        summary: `${c.needYou} need follow-up, ${c.onHold} on hold; this month ${c.dna} did not attend and ${c.cancelled} cancelled (${c.shortNotice} at short notice). ${c.rebooked} rebooked this week.`,
        items: s.missed
          .filter((m) => m.status === "new" || m.status === "open" || m.status === "on-hold")
          .map((m) => ({
            label: `${m.patient} · ${m.what === "dna" ? "did not attend" : "cancelled"}`,
            detail: `${m.next.title}${m.streak >= 2 ? ` · ${m.streak} in a row` : ""}`,
            href: `/care/operations/missed?id=${m.id}`,
          })),
        source: "Cancelled and did not attend",
      };
    }
    case "closeoff": {
      const c = closeOffTotals(s);
      const by = new Map<string, number>();
      for (const x of s.closeOff) by.set(x.therapistId, (by.get(x.therapistId) ?? 0) + 1);
      return {
        title: "Visits to close off",
        summary: `${c.open} visits not closed off, ${c.late} late (over 2 business days), ${c.started} started but not ended. Only the therapist can close off a visit.`,
        items: [...by].map(([id, n]) => ({
          label: name(id),
          detail: `${n} open`,
          href: "/care/operations/close-off",
        })),
        source: "Visits to close off",
      };
    }
    case "leave": {
      const list = pendingLeave(s);
      return {
        title: "Leave requests",
        summary: `${list.length} leave requests waiting. Leave is approved only once every booked visit in that time has a plan.`,
        items: list.map((l) => ({
          label: `${name(l.therapistId)} · ${l.type}`,
          detail: `${dayShort(l.fromD)} – ${dayShort(l.toD)} · ${l.clashes.filter((c) => !c.plan).length} of ${l.clashes.length} visits still need a plan`,
          href: `/care/therapists/leave?id=${l.id}`,
        })),
        source: "Leave requests",
      };
    }
    case "oversight": {
      const c = oversightCounts(s);
      return {
        title: "Clinical oversight",
        summary: `${c.incidents} open incidents (${c.decisionToday} need a reportable decision), ${c.reports} reports overdue, ${c.plans} plans due for review, ${c.lateCloseOffs} late close-offs, ${c.tasks} clinical tasks overdue. Admin reminds, reassigns or escalates; therapists do the clinical work.`,
        items: s.incidents
          .filter((i) => i.status !== "closed")
          .map((i) => ({
            label: `${i.patient} · ${i.title}`,
            detail: `${i.reportable === "unsure" ? "NDIS reportable: unsure" : i.reportable === "yes" ? "NDIS reportable" : "Not NDIS reportable"} · ${i.holder}`,
            href: "/care/oversight",
          })),
        source: "Clinical oversight",
      };
    }
    case "requests": {
      const app = openAppRequests(s);
      const texts = openTexts(s);
      return {
        title: "Patient app requests and failed texts",
        summary: `${app.length} patient app requests waiting for approval; ${texts.length} texts failed this week.`,
        items: [
          ...app.map((r) => ({
            label: `${r.patient} · ${r.kind === "health" ? "health info" : r.kind}`,
            detail: `${r.summary} · from ${r.from.name}`,
            href: `/care/operations/app-requests?id=${r.id}`,
          })),
          ...texts.map((t) => ({
            label: `${t.patient} · failed text`,
            detail: `${t.message} · to ${t.to.name}`,
            href: `/care/operations/failed-texts?id=${t.id}`,
          })),
        ],
        source: "Work & approvals",
      };
    }
    default: {
      const list = needsYouToday(s);
      return {
        title: "Needs you today",
        summary: `${list.length} items need the admin team today, most urgent first.`,
        items: list.map((n) => ({
          label: `${n.patient} · ${n.title}`,
          detail: `${n.sub}${n.owner ? ` · ${firstName(n.owner)}` : ""}`,
          href: n.href,
        })),
        source: "Work & approvals",
      };
    }
  }
}
