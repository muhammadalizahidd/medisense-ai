import type { AssessDto, ObservationDto, ScoreDto } from "./assess";
import type { ReportContext } from "./ot-flow";

type Source = {
  participant: string;
  profile: AssessDto["profile"];
  observations: Pick<
    ObservationDto,
    "item" | "source" | "performance" | "context" | "notes" | "result" | "reason" | "accepted"
  >[];
  scores: Pick<ScoreDto, "instrument" | "score" | "notes">[];
  /** Consent and visit mode as intake and booking recorded them. */
  consent: string;
  shareConsent: string;
  mode: string;
};

/** One observed activity in plain words for the report. */
export function observationLine(o: Source["observations"][number]) {
  if (o.performance === "Not assessed")
    return `${o.item}: not assessed${o.reason ? ` (${o.reason.toLowerCase()})` : ""}.`;
  const how = o.source === "Direct observation" ? "observed" : o.source.toLowerCase();
  const help = o.performance === "Independent" ? "independent" : `${o.performance.toLowerCase()}`;
  return `${o.item}: ${how}, ${help}.${o.notes ? ` ${o.notes}` : ""}`;
}

/** What the report needs besides the flow itself, from the assessment record. */
export function otContext(s: Source): ReportContext {
  return {
    patientFirst: s.participant.split(" ")[0] ?? s.participant,
    reason: s.profile.reason,
    referral: s.profile.referral,
    therapistSafety: s.profile.therapistSafety,
    observations: s.observations.filter((o) => o.accepted).map(observationLine),
    tools: s.scores.map((x) => `${x.instrument}: ${x.score}${x.notes ? ` (${x.notes})` : ""}`),
    recording: "",
    consent: `${s.consent === "Obtained" ? "Consent to assessment recorded at intake." : "Consent to assessment not recorded."}${s.shareConsent === "Obtained" ? " Agreed to share information with the referrer and GP." : ""}`,
    visit: s.mode === "Home" ? "Home visit" : s.mode,
  };
}
