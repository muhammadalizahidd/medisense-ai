import { Tag, type TagTone } from "@/components/ui/tag";
import type { ReferralStatus } from "@/lib/live/referral";

export const referralTone: Record<ReferralStatus, TagTone> = {
  Submitted: "available",
  "Needs Information": "monitor",
  "Under Admin Review": "available",
  "Clinical Triage": "live",
  "Funding Review": "live",
  Waitlisted: "neutral",
  Accepted: "healthy",
  Declined: "over",
  Withdrawn: "neutral",
  Closed: "neutral",
};

export function ReferralStatusTag({ status }: { status: ReferralStatus }) {
  return <Tag tone={referralTone[status]}>{status}</Tag>;
}
