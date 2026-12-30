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
  referralCounts,
  therapistOf,
} from "@/lib/admin-flow/derive";
import {
  headlineNumbers,
  listHref,
  NO_FILTERS,
  roomFor,
  taskCounts,
  teamToday,
  therapyCounts,
  visitsIn,
} from "@/lib/admin-flow/dashboard";
import {
  CHECK_SHORT,
  checksQueue,
  hrCounts,
  leaveNotReady,
  leaveVisits,
  notDecidedInTime,
  pendingHours,
  pendingLeaveList,
} from "@/lib/admin-flow/people";
import { bookingWhen, openBookings } from "@/lib/admin-flow/portal-actions";
import { seedFlow } from "@/lib/admin-flow/seed";
import { dayShort } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState } from "@/lib/admin-flow/types";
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
  "practice",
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
    case "practice": {
      const n = headlineNumbers(s, NO_FILTERS);
      const team = teamToday(s, NO_FILTERS);
      const tasks = taskCounts(s, NO_FILTERS);
      const room = roomFor(s, NO_FILTERS);
      return {
        title: "The practice today",
        summary: `${n.visits} visits today (${n.initial + n.review} assessments, ${n.sessions} sessions, ${n.telehealth} by telehealth). ${team.working} of ${team.total} therapists are working. ${tasks.open} open tasks, ${tasks.overdue} overdue and ${tasks.noOwner} with no owner. ${room.total} places are free for new patients.`,
        items: [
          ...therapyCounts(s, visitsIn(s, NO_FILTERS)).map((x) => ({
            label: SERVICE_NAME[x.key],
            detail: `${x.n} visits today`,
            href: listHref({ ...NO_FILTERS, therapy: x.key }, { show: "visits" }),
          })),
          ...room.rows.map((r) => ({
            label: `Room in ${SERVICE_NAME[r.discipline]}`,
            detail: r.cells
              .map((c) => (c.team ? `${c.area} ${c.n} places` : `${c.area} no therapist`))
              .join(" · "),
            href: listHref({ ...NO_FILTERS, therapy: r.discipline }, { show: "room" }),
          })),
        ],
        source: "Dashboard",
      };
    }
    case "referrals": {
      const c = referralCounts(s);
      return {
        title: "Referrals inbox",
        summary: `${c.open} open referrals: ${c.review} to review (${c.reviewNoOwner} with no owner), ${c.info} waiting on information, ${c.ready} ready to match a therapist, ${c.waitlisted} waitlisted.`,
        items: openReferrals(s).map((r) => ({
          label: `${r.first} ${r.last} · ${r.program}`,
          detail: `${r.stage.replace("-", " ")} · owner ${r.owner ?? "none"}`,
          href: `/care/intake?who=${r.id}`,
        })),
        source: "Referrals inbox",
      };
    }
    case "changes": {
      const c = changeCounts(s);
      return {
        title: "Change requests",
        summary: `${c.new} new, ${c.waiting} waiting on the family, ${c.doneWeek} done this week, and ${c.bookings} new visits asked for from the portal. Admin answers within 1 business day.`,
        items: [
          ...openBookings(s).map((b) => ({
            label: `${b.patient} · asked for a ${b.discipline} visit`,
            detail: `${b.place} · ${bookingWhen(b)} · from ${b.from.name}`,
            href: `/care/operations/changes?show=bookings&id=${b.id}`,
          })),
          ...s.changes
            .filter((x) => x.status === "new" || x.status === "waiting")
            .map((x) => ({
              label: `${x.patient} · ${x.summary}`,
              detail: `${x.status === "new" ? "New" : "Waiting on family"} · from ${x.from.name}`,
              href: `/care/operations/changes?id=${x.id}`,
            })),
        ],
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
      const c = hrCounts(s);
      const look = {
        review: "waiting for review",
        expired: "expired",
        renew: "due for renewal",
        missing: "missing",
      };
      return {
        title: "People and HR",
        summary: `${c.total} waiting: ${c.leave} leave requests (${c.late} not decided in time), ${c.hours} change of hours and ${c.checks} registration and checks. Leave is approved only once every booked visit in that time has a plan; only the clinical lead verifies checks.`,
        items: [
          ...pendingLeaveList(s).map((l) => ({
            label: `${name(l.therapistId)} · ${l.type}`,
            detail: `${dayShort(l.fromD)} – ${dayShort(l.toD)} · ${notDecidedInTime(l) ? "not decided in time · " : ""}${leaveNotReady(s, l).length} of ${leaveVisits(s, l).length} visits still need a plan`,
            href: `/care/hr?id=${l.id}`,
          })),
          ...pendingHours(s).map((h) => ({
            label: `${name(h.therapistId)} · change of hours`,
            detail: `${h.summary} from ${dayShort(h.fromD)}`,
            href: `/care/hr?tab=hours&id=${h.id}`,
          })),
          ...checksQueue(s).map((x) => ({
            label: `${x.t.name} · registration and checks`,
            detail: `${x.check ? CHECK_SHORT[x.check.kind] : "Check"} ${look[x.group]}`,
            href: `/care/hr?tab=checks&id=${x.t.id}`,
          })),
        ],
        source: "People and HR",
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
            detail: `${r.summary} · from ${r.from.name}${r.reply ? ` · answered: ${r.reply}` : ""}`,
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
