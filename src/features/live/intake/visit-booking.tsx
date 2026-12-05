import { ClipboardList, FileInput, Languages, ListChecks, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { visitPurposeLabel, visitSettingLabel, type VisitBookingDto } from "@/lib/live/intake";

/**
 * What reception recorded when booking: purpose, setting and the reason in the patient's own
 * words. With `details`, also consent, communication needs, the previous visit's next action,
 * what intake is still finishing and a referral still in review.
 */
export function VisitBooking({
  booking: b,
  details = false,
  className,
}: {
  booking: VisitBookingDto;
  details?: boolean;
  className?: string;
}) {
  const meta = [
    b.visitPurpose && visitPurposeLabel[b.visitPurpose],
    b.setting && visitSettingLabel[b.setting],
  ].filter(Boolean);
  const extra =
    details &&
    (b.intakePending.length > 0 ||
      b.referral !== null ||
      b.consent !== null ||
      b.needs.length > 0 ||
      b.previous !== null);
  if (!meta.length && !b.reason && !b.held && !extra) return null;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {(meta.length > 0 || b.reason || b.held) && (
        <p className="flex flex-wrap items-center gap-1.5 text-small text-ink-700">
          {b.held && (
            <span className="inline-flex items-center gap-1 rounded-tag bg-watch-bg px-1.5 py-0.5 text-caption font-semibold text-watch">
              <span className="size-1.5 rounded-full bg-watch-dot" aria-hidden="true" />
              Held: awaiting referral review
            </span>
          )}
          {meta.map((m) => (
            <span
              key={m}
              className="rounded-tag border border-border-strong px-1.5 py-0.5 text-caption font-medium text-ink-700"
            >
              {m}
            </span>
          ))}
          {b.reason && <span className="text-ink-900">&ldquo;{b.reason}&rdquo;</span>}
        </p>
      )}
      {details && b.previous && (
        <p className="flex items-start gap-1.5 text-caption text-ink-500">
          <ListChecks className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          <span>
            Follow-up from <span className="font-mono">{b.previous.ref}</span>: {b.previous.choice}
            {b.previous.nextFocus ? `. Next focus: ${b.previous.nextFocus}` : ""}.
          </span>
        </p>
      )}
      {details && b.consent && (
        <p className="flex items-start gap-1.5 text-caption text-ink-500">
          <ShieldCheck className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          {b.consent === "given"
            ? "Consent to care is recorded."
            : "Consent to care is still to confirm at this visit."}
        </p>
      )}
      {details && b.needs.length > 0 && (
        <p className="flex items-start gap-1.5 text-caption text-ink-500">
          <Languages className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          {b.needs.join(" · ")}
        </p>
      )}
      {details && b.intakePending.length > 0 && (
        <p className="flex items-start gap-1.5 text-caption text-ink-500">
          <ClipboardList className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          Intake is still finishing: {b.intakePending.join(", ").toLowerCase()}. Confirm these at
          the visit if they matter for your care.
        </p>
      )}
      {details && b.referral && !b.referral.ready && (
        <p className="flex items-start gap-1.5 text-caption text-ink-500">
          <FileInput className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          Referral <span className="font-mono">{b.referral.reference}</span> is still in review (
          {b.referral.status.toLowerCase()}).
        </p>
      )}
    </div>
  );
}
