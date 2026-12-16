"use client";

import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { areaOf, gasFromScores, intervalText } from "@/lib/live/ot-flow";
import { useOnline } from "@/lib/live/outbox";
import { todayInput } from "@/lib/live/time";
import type { PlanFullDto } from "@/lib/live/tplan";
import { useUnified } from "./context";
import { liveGoals, planDay, schedule } from "./plan-bits";

export type PlanDraft = ReturnType<typeof usePlanDraft>;

/** What a draft plan can do and what it still needs, shared by the editor and the side column. */
export function usePlanDraft(p: PlanFullDto) {
  const { a, f, planAct } = useUnified();
  const [signing, setSigning] = useState(false);
  const online = useOnline();
  const first = a.participant.split(" ")[0] ?? a.participant;
  const live = liveGoals(p);
  const { dates, review } = schedule(p);

  const header = (change: Record<string, unknown>) =>
    planAct(
      {
        type: "header",
        planType: p.planType || "Initial",
        rationale: p.rationale || f.interpretation,
        priorities: p.priorities,
        setting: p.setting || "Home",
        startDate: p.startDate,
        reviewDate: p.reviewDate,
        expectedEnd: p.expectedEnd,
        informed: p.informed,
        informedNotes: p.informedNotes,
        riskAcknowledged: p.riskAcknowledged,
        frequency: p.frequency,
        duration: p.duration,
        noAssessmentReason: p.noAssessmentReason,
        ...change,
      },
      "Saved",
    );

  /** Adds a goal and drafts its levels; returns its id so it can open straight away. */
  const addGoal = async (
    title: string,
    baseline: number | null,
    importance: number | null,
    quoted = false,
  ) => {
    const id = crypto.randomUUID();
    const target = baseline === null ? null : Math.min(10, baseline + 3);
    const ok = await planAct(
      {
        type: "goal",
        goal: {
          id,
          title: title.slice(0, 120),
          description: quoted
            ? `${first} will work towards: “${title}”.`
            : baseline === null
              ? `${first} will improve their ${title.toLowerCase()}.`
              : `${first} will rate their performance in ${title.toLowerCase()} at ${target}/10, from ${baseline}/10 now.`,
          category: /self/i.test(areaOf[title] ?? "") ? "Self-care" : "Participation",
          ownership: "Shared decision",
          priority: (importance ?? 5) >= 8 ? "High" : (importance ?? 5) >= 5 ? "Medium" : "Low",
          horizon: "Short-term",
          horizonReason: "",
          type: "Numeric",
          direction: "Increase",
          baseline: baseline === null ? "" : String(baseline),
          target: target === null ? "" : String(target),
          unit: "/10",
          instrument: "COPM",
          context: "",
          reviewFrequency: "Every 4 sessions",
          targetDate: "",
          baselineAlternative: baseline === null ? "Rated at the first session" : "",
        },
      },
      "Goal added",
    );
    if (!ok) return null;
    await planAct(
      { type: "goal-gas", goalId: id, gas: gasFromScores(baseline, target), timeframe: "6 weeks" },
      "Goal attainment levels drafted",
    );
    return id;
  };

  /** A goal on a starred assessment result: same unit, the baseline fixed, the target to set. */
  const addMeasured = async (s: {
    id: string;
    title: string;
    value: string;
    unit: string;
    conditions: string;
  }) => {
    const id = crypto.randomUUID();
    const ok = await planAct(
      {
        type: "goal",
        goal: {
          id,
          title: s.title.slice(0, 120),
          description: `${first} will improve in ${s.title.toLowerCase()}, from ${s.value} ${s.unit} now.`,
          category: "Self-care",
          ownership: "Shared decision",
          priority: "Medium",
          horizon: "Short-term",
          horizonReason: "",
          type: "Numeric",
          direction: "Increase",
          baseline: s.value,
          target: "",
          unit: s.unit.slice(0, 60),
          instrument: "",
          context: s.conditions.slice(0, 300),
          reviewFrequency: "Every 4 sessions",
          targetDate: "",
          baselineAlternative: "",
          sourceItem: s.id,
        },
      },
      "Goal added",
    );
    if (!ok) return null;
    await planAct(
      {
        type: "goal-gas",
        goalId: id,
        gas: { "-2": "", "-1": "", "0": "", "1": "", "2": "" },
        timeframe: "8 weeks",
      },
      "Saved",
    );
    return id;
  };

  // Signing books the sessions too; the message says how many, and which dates still need a time.
  const signAndBook = async () => {
    const r = await planAct({ type: "sign" }, "Saved");
    if (!r) return false;
    const booked = Array.isArray(r.booked) ? r.booked.length : 0;
    const skipped = Array.isArray(r.skipped) ? r.skipped.length : 0;
    const problem = typeof r.bookingNote === "string" ? r.bookingNote : "";
    toast(
      booked
        ? `Plan signed · ${booked} session${booked === 1 ? "" : "s"} booked`
        : "Plan signed and active",
      {
        tone: problem || skipped ? "warning" : "success",
        detail: problem
          ? `The sessions weren't booked: ${problem}`
          : skipped
            ? `${skipped} date${skipped === 1 ? "" : "s"} clashed and still need a time. Book them under Plan & goals.`
            : undefined,
      },
    );
    return true;
  };

  const sign = async () => {
    setSigning(true);
    // The plan's own rules decide; this only sends what the tab already shows.
    const saved = await header({
      rationale: p.rationale || f.interpretation,
      reviewDate: p.reviewDate || review,
      expectedEnd: dates.at(-1) ?? p.expectedEnd,
      frequency: p.ot.interval
        ? `${intervalText(p.ot.interval, p.ot.days)}, ${p.ot.sessions ?? 0} sessions`
        : p.frequency,
      duration: p.ot.minutes ? `${p.ot.minutes} minutes` : p.duration,
    });
    const ready =
      saved &&
      (p.state === "Ready for Approval" ||
        (await planAct({ type: "move", to: "Ready for Approval", reason: "" }, "Plan checked")));
    const signed = ready ? await signAndBook() : false;
    setSigning(false);
    return signed;
  };

  // Only matters while the first session itself is still to book.
  const past =
    !p.booked &&
    p.startDate === todayInput() &&
    p.ot.time &&
    p.ot.time <= new Date().toTimeString().slice(0, 5);
  const needs = {
    goals: [
      !live.length && "Add at least one goal",
      ...live.map((g) => g.sourceItem && !g.target && `Set a target for “${g.title}”`),
    ],
    sessions: [
      !p.ot.sessions && "Type the number of sessions",
      !p.ot.interval && "Choose how often",
      p.ot.interval === "Weekly" && !p.ot.days?.length && "Choose the day of the week",
      !p.ot.time && "Choose the session time",
      !p.startDate && "Choose the first session date",
      past && "Choose a later time or date: the first session has already started",
    ],
    agreement: [
      p.informed !== "Agreed" && `Record that ${first} agrees to the plan`,
      a.profile.precautions && !p.riskAcknowledged && "Acknowledge the precautions",
      !(p.rationale || f.interpretation).trim() && "Write why this plan",
    ],
  };
  const left = {
    goals: needs.goals.filter((x): x is string => Boolean(x)),
    sessions: needs.sessions.filter((x): x is string => Boolean(x)),
    agreement: needs.agreement.filter((x): x is string => Boolean(x)),
  };
  const todo = [...left.goals, ...left.sessions, ...left.agreement];
  const coSign = p.blockers.some((b) => b.startsWith("Send for Clinical Lead"));
  const reviewOn = p.reviewDate || review;
  const checks = [
    {
      name: "Goals",
      ok: !left.goals.length,
      text: live.length
        ? `${live.length}${live.every((g) => g.baseline && g.target) ? " with a baseline and target" : ", some without a baseline or target"}`
        : "none yet",
      anchor: "pl-goals",
    },
    {
      name: "Sessions",
      ok: !left.sessions.length,
      text: p.ot.sessions
        ? `${p.ot.sessions} ${p.ot.interval.toLowerCase()}${p.startDate ? `, first on ${planDay(p.startDate)}` : ""}`
        : "not set",
      anchor: "pl-sessions",
    },
    {
      name: "Review",
      ok: Boolean(reviewOn),
      text: reviewOn ? planDay(reviewOn) : "set from the sessions",
      anchor: "pl-sessions",
    },
    {
      name: "Agreement",
      ok: !left.agreement.length,
      text: left.agreement.length
        ? "still to record"
        : `${first} agreed${a.profile.precautions ? ", precautions considered" : ""}`,
      anchor: "pl-agree",
    },
  ];
  // Only what would make the plan wrong or unsafe stops a signature; the rest is optional.
  const required = [
    p.informed === "Declined" && "The plan was declined",
    a.profile.precautions && !p.riskAcknowledged && "Acknowledge the precautions",
  ].filter((x): x is string => Boolean(x));
  const canSign =
    !required.length && !signing && online && !(coSign && p.state !== "Ready for Approval");
  return {
    first,
    live,
    dates,
    review: reviewOn,
    header,
    addGoal,
    addMeasured,
    sign,
    signing,
    online,
    left,
    todo,
    required,
    coSign,
    checks,
    canSign,
  };
}
