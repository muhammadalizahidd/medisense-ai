import "server-only";
import type { Answer } from "@/lib/knowledge/state";
import { understandBooking } from "../booking-agent";
import type { UserDoc } from "../models";

/**
 * Booking requests typed into the Ask tab (spec §6). Ask never books: it shows what it
 * understood and hands the request, with that context, to the Booking Agent, where real free
 * times are offered and nothing changes until the person confirms.
 */
const BOOKING =
  /^(please )?(book|schedule|reschedule|move|cancel|rebook)\b|\b(book|reschedule|rebook|cancel)\b.{0,40}\b(visit|appointment|session)s?\b|\b(visit|appointment|session)\b.{0,30}\b(book|reschedule|move|cancel)(ed)?\b.{0,20}\b(to|for)\b/i;

/** Questions about bookings ("how many visits were cancelled") are reports, not requests. */
const QUESTION = /^(how many|how much|what|which|who|when|why|show|list|report|count)\b/i;

export async function bookingHandoff(user: UserDoc, question: string): Promise<Answer | null> {
  const q = question.trim();
  if (!BOOKING.test(q) || QUESTION.test(q)) return null;
  let understood: Awaited<ReturnType<typeof understandBooking>>;
  try {
    understood = await understandBooking(user, q);
  } catch {
    return null;
  }
  const p = understood.parsed;
  if (!p.task) return null;
  const parts = [
    understood.task,
    understood.patient ? `for ${understood.patient}` : null,
    p.day ? `on ${p.day}` : null,
    p.part,
    p.telehealth ? "by video" : null,
  ].filter(Boolean);
  return {
    title: "This is a booking request",
    intro: `Ask only reads records, so the Booking Agent will take it from here. It offers real free times, checks them again when you confirm, and won't book twice.${understood.patient ? "" : " It will ask which patient."}`,
    items: [
      { label: "Understood", detail: parts.join(" ") || q },
      {
        label: "Nothing changes yet",
        detail: "You review the proposal and confirm it in the Booking Agent.",
      },
    ],
    sources: ["Booking agent"],
    handoff: { href: "agent", summary: q },
  };
}
