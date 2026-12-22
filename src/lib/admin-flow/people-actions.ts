import {
  audit,
  bool,
  FlowError,
  notify,
  num,
  optStr,
  str,
  uid,
  visitOf,
  type Actor,
  type FlowAction,
} from "./action-kit";
import { firstName, patientOf, suggestSlots, therapistOf } from "./derive";
import {
  balanceKind,
  blockedVisits,
  checkLook,
  checkName,
  checkOf,
  countLeave,
  describeWeekChange,
  handoverList,
  hoursRequestVisits,
  isFree,
  leaveNotReady,
  leaveOn,
  leaveVisits,
  nextFree,
  notDecidedInTime,
  planLabel,
  regionLabel,
  requiredChecks,
  sickRun,
  spanLabel,
  unwellSpan,
  unwellVisits,
  visitsInClosure,
  weekOn,
  type UnwellLength,
} from "./people";
import { addBusinessDays, clock, dayShort, dayYear, must, nowMin } from "./time";
import {
  CLINICAL_LEAD,
  DISCIPLINES,
  LEAVE_TYPES,
  ME,
  PLACES,
  PROGRAMS,
  SERVICE_NAME,
  type Area,
  type CheckFile,
  type CheckKind,
  type ChangeRequest,
  type Closure,
  type DayHours,
  type Discipline,
  type FlowState,
  type LeavePart,
  type LeavePlan,
  type LeaveType,
  type Place,
  type Program,
  type Therapist,
  type Visit,
} from "./types";

/*
 * Leave, working hours, registration and checks, closures, and people joining or leaving. A
 * therapist asks; HR or the clinical lead decides; only a decision changes a booking or tells a
 * family.
 */

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const person = (s: FlowState, id: string | undefined) => {
  const t = therapistOf(s, id);
  if (!t) throw new FlowError("Therapist not found");
  return t;
};
const adminOnly = (actor: Actor) => {
  if (actor.role !== "admin") throw new FlowError("Only admin or HR can do this");
};
/** The therapist an action is about: their own record, or the one admin chose. */
const subject = (s: FlowState, a: FlowAction, actor: Actor) =>
  person(s, actor.role === "therapist" ? actor.therapistId : str(a, "therapistId"));
const log = (t: Therapist, text: string, sub: string) => {
  t.history = [{ text, sub, d: 0 }, ...t.history].slice(0, 12);
};

/** Puts a booked visit into Change requests because of something on Medisense's side. */
export function visitToChange(
  s: FlowState,
  v: Visit,
  why: {
    cause: NonNullable<ChangeRequest["cause"]>;
    kind?: "time" | "therapist";
    words: string;
    via: string;
    asked: string;
    urgent?: boolean;
  },
) {
  if (s.changes.some((c) => c.visitId === v.id && (c.status === "new" || c.status === "waiting")))
    return false;
  const t = therapistOf(s, v.therapistId);
  const pt = patientOf(s, v.patientId);
  const kind = why.kind ?? "time";
  const slots = suggestSlots(s, v.therapistId, Math.max(v.d, 0) + 1, v.length, v.start);
  s.changes.unshift({
    id: uid("CR"),
    patientId: v.patientId,
    patient: v.patient,
    program: v.program ?? pt?.program ?? "NDIS",
    discipline: t?.discipline ?? "OT",
    therapistId: v.therapistId,
    kind,
    summary: kind === "therapist" ? "Change therapist" : "Time change",
    detail: `${dayShort(v.d)} ${clock(v.start)} · ${why.asked}`,
    from: { name: t?.name ?? "Medisense", relation: "therapist", via: why.via },
    words: why.words,
    receivedD: 0,
    receivedMin: nowMin(),
    status: "new",
    visitId: v.id,
    booked: {
      d: v.d,
      start: v.start,
      type: v.type,
      place: v.place,
      suburb: v.suburb ?? pt?.suburb ?? "",
    },
    asked: why.asked,
    options:
      kind === "therapist"
        ? [
            { d: v.d, start: v.start, note: "Same time, with a colleague", tag: "Best" as const },
            ...slots.map((x) => ({ d: x.d, start: x.start, note: x.note })),
          ]
        : slots,
    cause: why.cause,
    urgent: why.urgent,
  });
  v.changeRequested = true;
  return true;
}

/** Moves a visit to someone who can take it, or sends it to Change requests when they can't. */
function handTo(s: FlowState, v: Visit, to: Therapist) {
  if (!isFree(s, to, v.d, v.start, v.length, v.id)) {
    const slot = nextFree(s, to, v.d - 1, v.start, v.length);
    if (!slot) return false;
    v.d = slot.d;
    v.start = slot.start;
  }
  v.therapistId = to.id;
  v.confirmed = false;
  return true;
}

function applyPlan(s: FlowState, v: Visit, plan: LeavePlan, away: Therapist, to: string) {
  if (plan.kind === "cover" || plan.kind === "telehealth") {
    const cover = person(s, plan.therapistId);
    v.therapistId = cover.id;
    if (plan.kind === "telehealth") v.place = "Telehealth";
    notify(
      s,
      cover.id,
      "Cover visit",
      `${v.patient} · ${dayShort(v.d)} ${clock(v.start)} · for ${away.name}`,
    );
  } else if (plan.kind === "move") {
    v.d = plan.d ?? v.d;
    v.start = plan.start ?? v.start;
    v.confirmed = false;
  } else {
    v.status = "cancelled";
    v.closedOff = true;
    v.movedTo = "Next time offered to the family";
  }
  v.changeRequested = false;
  if (v.patientId) notify(s, v.patientId, "Visit changed", `${v.patient}: ${to}`);
}

const hoursIn = (value: unknown): DayHours[] => {
  if (!Array.isArray(value)) throw new FlowError("Choose the days and hours");
  const week = value.map((x: Record<string, unknown>) => ({
    wd: Number(x.wd),
    start: Number(x.start),
    end: Number(x.end),
  }));
  if (week.length === 0) throw new FlowError("Choose at least one working day");
  if (week.some((h) => !(h.wd >= 1 && h.wd <= 5) || !(h.start < h.end)))
    throw new FlowError("Each day's finish must be after its start");
  return week.sort((x, y) => x.wd - y.wd);
};

const fileIn = (value: unknown): CheckFile => {
  const f = value as Partial<CheckFile> | undefined;
  if (!f || typeof f.name !== "string" || !f.name) throw new FlowError("Add the document");
  return {
    name: f.name.slice(0, 120),
    size: typeof f.size === "string" ? f.size.slice(0, 20) : "",
    data: typeof f.data === "string" && f.data.length < 900_000 ? f.data : undefined,
  };
};

const scopeIn = (value: unknown): Closure["scope"] => {
  const x = (value ?? {}) as Record<string, unknown>;
  if (x.kind === "region" && (x.area === "North" || x.area === "South"))
    return { kind: "region", area: x.area };
  if (x.kind === "team" && DISCIPLINES.includes(x.discipline as Discipline))
    return {
      kind: "team",
      discipline: x.discipline as Discipline,
      ...(x.area === "North" || x.area === "South" ? { area: x.area as Area } : {}),
    };
  if (x.kind === "people" && Array.isArray(x.ids) && x.ids.length)
    return { kind: "people", ids: x.ids.filter((i): i is string => typeof i === "string") };
  if (x.kind === "everyone") return { kind: "everyone" };
  throw new FlowError("Choose who it applies to");
};

const takeBalance = (t: Therapist, type: LeaveType, days: number) => {
  const kind = balanceKind(type);
  if (kind) t.leave[kind].left = Math.max(0, Math.round((t.leave[kind].left - days) * 10) / 10);
  else if (type === "Training") t.leave.training += days;
};

export function applyPeopleAction(s: FlowState, a: FlowAction, actor: Actor): string {
  const leaveById = () => {
    const l = s.leave.find((x) => x.id === str(a, "id"));
    if (!l) throw new FlowError("Leave request not found");
    return l;
  };
  const waiting = () => {
    adminOnly(actor);
    const l = leaveById();
    if (l.status !== "pending") throw new FlowError("This request is already decided");
    return l;
  };

  switch (a.type) {
    /* Leave. */
    case "leave.create": {
      const t = subject(s, a, actor);
      const type = LEAVE_TYPES.find((x) => x === a.leaveType) ?? "Annual leave";
      const fromD = num(a, "fromD");
      const toD = num(a, "toD");
      const part = (["day", "morning", "afternoon", "hours"] as LeavePart[]).find(
        (x) => x === a.part,
      );
      const draft = bool(a, "draft");
      if (toD < fromD) throw new FlowError("The leave ends before it starts");
      if (part === "hours" && num(a, "toMin") <= num(a, "fromMin"))
        throw new FlowError("The finish time must be after the start");
      const id = optStr(a, "id");
      const span = {
        fromD,
        toD,
        part: part ?? ("day" as const),
        fromMin: typeof a.fromMin === "number" ? a.fromMin : undefined,
        toMin: typeof a.toMin === "number" ? a.toMin : undefined,
      };
      const n = countLeave(s, t, span);
      if (!draft) {
        if (n.hours === 0)
          throw new FlowError(`${firstName(t.name)} doesn't work then, so no leave is needed`);
        if (actor.role === "therapist" && fromD < 0)
          throw new FlowError("Choose today or a later day. Ask admin to add past leave.");
        const clash = s.leave.find(
          (l) =>
            l.id !== id &&
            l.therapistId === t.id &&
            ["pending", "approved", "taken"].includes(l.status) &&
            l.fromD <= toD &&
            fromD <= l.toD,
        );
        if (clash)
          throw new FlowError(
            `There is already leave on some of those days (${spanLabel(clash.fromD, clash.toD)})`,
          );
        const kind = balanceKind(type);
        if (kind && t.leave[kind].left < n.days)
          throw new FlowError(
            `Only ${t.leave[kind].left} days of ${type.toLowerCase()} left. Choose fewer days or unpaid leave.`,
          );
      }
      s.leave = s.leave.filter(
        (l) => !(l.id === id && l.status === "draft" && l.therapistId === t.id),
      );
      s.leave.unshift({
        id: uid("LV"),
        therapistId: t.id,
        type,
        ...span,
        workDays: n.days,
        hours: n.hours,
        askedD: 0,
        via: actor.role === "therapist" ? "their profile" : `recorded by ${actor.name}`,
        status: draft ? "draft" : "pending",
        note: optStr(a, "note")?.slice(0, 300),
        away: optStr(a, "away")?.slice(0, 500),
        plans: {},
      });
      if (draft) return "Draft saved";
      notify(s, "admin", "Leave request", `${t.name}: ${spanLabel(fromD, toD)}`);
      audit(s, actor, "Asked for leave", "available", type, t.name, spanLabel(fromD, toD, true));
      const visits = leaveVisits(s, must(s.leave[0], "leave")).length;
      return visits
        ? `Sent to HR. The days are held and admin plans the ${count(visits, "visit")}.`
        : "Sent to HR. The days are held while they decide.";
    }
    case "leave.withdraw": {
      const l = leaveById();
      if (actor.role === "therapist" && l.therapistId !== actor.therapistId)
        throw new FlowError("This isn't yours");
      if (l.status !== "pending" && l.status !== "draft")
        throw new FlowError("Only a request still waiting can be withdrawn");
      s.leave = s.leave.filter((x) => x.id !== l.id);
      return l.status === "draft" ? "Draft deleted" : "Request withdrawn. The days are free again.";
    }
    case "leave.plan": {
      const l = waiting();
      const v = leaveVisits(s, l).find((x) => x.id === str(a, "visitId"));
      if (!v) throw new FlowError("Visit not found");
      const p = a.plan as LeavePlan | null;
      if (!p) {
        delete l.plans[v.id];
        return "Still needs a plan";
      }
      const t = person(s, l.therapistId);
      if (p.kind === "move") {
        if (typeof p.d !== "number" || typeof p.start !== "number")
          throw new FlowError("Choose a day and time");
        if (p.d <= l.toD && p.d >= l.fromD) throw new FlowError("That day is inside the leave");
        if (!isFree(s, t, p.d, p.start, v.length, v.id))
          throw new FlowError(`${firstName(t.name)} isn't free then`);
        l.plans[v.id] = { kind: "move", d: p.d, start: p.start };
      } else if (p.kind === "cover" || p.kind === "telehealth") {
        const cover = person(s, p.therapistId);
        l.plans[v.id] = {
          kind: p.kind,
          therapistId: cover.id,
          // Someone the patient hasn't met: their family agrees before anything is booked.
          family: "to-ask",
        };
      } else if (p.kind === "cancel") l.plans[v.id] = { kind: "cancel" };
      else throw new FlowError("Choose what happens to the visit");
      return "Planned";
    }
    case "leave.ask": {
      const l = waiting();
      const v = visitOf(s, str(a, "visitId"));
      const p = l.plans[v.id];
      if (!p?.family) throw new FlowError("Nothing to ask the family");
      p.family = "asked";
      if (v.patientId)
        notify(
          s,
          v.patientId,
          "Is another therapist OK?",
          `${person(s, p.therapistId).name} can see ${firstName(v.patient)} on ${dayShort(v.d)} ${clock(v.start)}. Please tell us if that's OK.`,
        );
      return `Question sent to ${firstName(v.patient)}'s family`;
    }
    case "leave.answer": {
      const v = visitOf(s, str(a, "visitId"));
      if (actor.role === "family" && v.patientId !== optStr(a, "patientId"))
        throw new FlowError("This isn't yours");
      const l = s.leave.find(
        (x) => x.status === "pending" && x.plans[v.id]?.family && leaveVisits(s, x).includes(v),
      );
      const p = l?.plans[v.id];
      if (!p) throw new FlowError("Nothing is waiting for an answer");
      p.family = bool(a, "agreed") ? "agreed" : "declined";
      notify(
        s,
        "admin",
        `${firstName(v.patient)}'s family answered`,
        p.family === "agreed" ? "They agreed to the new therapist" : "They said no",
      );
      return p.family === "agreed" ? "Agreed. The visit is ready." : "Noted. Choose another plan.";
    }
    case "leave.approve": {
      const l = waiting();
      const t = person(s, l.therapistId);
      if (notDecidedInTime(l) && l.toD < 0)
        throw new FlowError("Those dates have passed. Record what was taken, or decline.");
      const open = leaveNotReady(s, l);
      if (open.length)
        throw new FlowError(
          `${count(open.length, "visit")} ${open.length === 1 ? "isn't" : "aren't"} ready yet`,
        );
      const visits = leaveVisits(s, l);
      for (const v of visits) {
        const plan = must(l.plans[v.id], "plan");
        // Someone else may have booked the time since it was planned.
        if (plan.kind === "move" && !isFree(s, t, plan.d ?? 0, plan.start ?? 0, v.length, v.id))
          throw new FlowError(
            `${firstName(v.patient)}'s new time is no longer free. Choose another.`,
          );
        if (
          plan.therapistId &&
          !isFree(s, person(s, plan.therapistId), v.d, v.start, v.length, v.id)
        )
          throw new FlowError(
            `${person(s, plan.therapistId).name} is no longer free for ${firstName(v.patient)}. Choose another plan.`,
          );
      }
      for (const v of visits) {
        const plan = must(l.plans[v.id], "plan");
        applyPlan(s, v, plan, t, planLabel(s, l, plan).label.toLowerCase());
      }
      l.status = "approved";
      l.decidedBy = actor.name;
      l.decidedD = 0;
      takeBalance(t, l.type, l.workDays);
      if (l.away) t.away = { fromD: l.fromD, toD: l.toD, text: l.away };
      notify(
        s,
        t.id,
        "Leave approved",
        `${spanLabel(l.fromD, l.toD)}. Your calendar is blocked and your visits are planned.`,
      );
      notify(s, "lead", "Leave approved", `${t.name}: ${spanLabel(l.fromD, l.toD)}`);
      audit(s, actor, "Approved leave", "healthy", l.type, t.name, spanLabel(l.fromD, l.toD, true));
      s.doneToday += 1;
      return visits.length
        ? `Leave approved. ${count(visits.length, "visit")} changed and families told.`
        : `Leave approved. ${firstName(t.name)} is told.`;
    }
    case "leave.record": {
      const l = waiting();
      const t = person(s, l.therapistId);
      if (!notDecidedInTime(l)) throw new FlowError("This leave hasn't started yet");
      const days = Math.max(0, Math.min(l.workDays, num(a, "days")));
      const open = leaveVisits(s, l).filter((v) => v.d >= 0);
      if (open.length && l.toD >= 0)
        for (const v of open)
          visitToChange(s, v, {
            cause: "leave",
            words: `${firstName(t.name)} is on leave. The leave was recorded after it started.`,
            via: "People and HR",
            asked: "Another time or therapist",
            urgent: true,
          });
      l.status = "taken";
      l.workDays = days;
      l.hours = days * 8;
      l.decidedBy = actor.name;
      l.decidedD = 0;
      takeBalance(t, l.type, days);
      notify(s, t.id, "Leave recorded", `${spanLabel(l.fromD, l.toD)} · ${count(days, "day")}`);
      audit(s, actor, "Recorded leave", "neutral", l.type, t.name, `${count(days, "day")} taken`);
      s.doneToday += 1;
      return `Recorded: ${count(days, "day")} taken${open.length ? `. ${count(open.length, "visit")} sent to Change requests.` : ""}`;
    }
    case "leave.decline": {
      const l = waiting();
      const reason = str(a, "reason").trim();
      if (!reason) throw new FlowError("Give a reason the therapist will see");
      const other = optStr(a, "other")?.trim();
      l.status = "declined";
      l.declineReason = other ? `${reason} ${other}` : reason;
      l.decidedBy = actor.name;
      l.decidedD = 0;
      l.plans = {};
      const t = person(s, l.therapistId);
      notify(s, t.id, "Leave not approved", l.declineReason);
      audit(s, actor, "Declined leave", "over", l.type, t.name, l.declineReason);
      s.doneToday += 1;
      return `Declined. ${firstName(t.name)} sees the reason and the days are free again.`;
    }

    /* Unwell today. */
    case "unwell.tell": {
      const t = subject(s, a, actor);
      const length = (["today", "two", "unsure"] as UnwellLength[]).find((x) => x === a.length);
      if (!length) throw new FlowError("Choose how long you'll be away");
      const span = unwellSpan(length);
      if (leaveOn(s, t.id, 0)) throw new FlowError("Today is already recorded as leave");
      const visits = unwellVisits(s, t.id, length);
      const n = countLeave(s, t, { ...span, part: "day" });
      const note = optStr(a, "note")?.trim();
      s.leave.unshift({
        id: uid("LV"),
        therapistId: t.id,
        type: "Personal or carer's leave",
        ...span,
        part: "day",
        workDays: n.days,
        hours: n.hours,
        askedD: 0,
        via: "I'm unwell today",
        status: "approved",
        note,
        plans: {},
        decidedBy: "Recorded automatically",
        decidedD: 0,
      });
      takeBalance(t, "Personal or carer's leave", n.days);
      const run = sickRun(s, t, span.toD);
      if (run > 2) must(s.leave[0], "leave").certificateNeeded = true;
      for (const v of visits)
        visitToChange(s, v, {
          cause: "unwell",
          words: note || `${firstName(t.name)} is unwell and can't make this visit.`,
          via: "Unwell today",
          asked: "Another time or therapist",
          urgent: true,
        });
      if (length === "unsure")
        s.tasks.unshift({
          id: uid("T"),
          title: `Check in with ${firstName(t.name)}: back at work?`,
          owner: ME,
          dueD: addBusinessDays(0, 1),
          done: false,
          source: "Unwell today",
        });
      notify(
        s,
        "admin",
        `${t.name} is unwell today`,
        `${count(visits.length, "visit")} to move or cover`,
      );
      if (run > 2)
        notify(
          s,
          t.id,
          "Medical certificate needed",
          "You've been off more than 2 days in a row. Add a certificate in Leave.",
        );
      audit(
        s,
        actor,
        "Unwell today",
        "over",
        "Personal leave",
        t.name,
        count(visits.length, "visit"),
      );
      return visits.length
        ? `Admin has been told. ${count(visits.length, "visit")} will be moved. Rest up.`
        : "Admin has been told. Rest up.";
    }
    case "leave.certificate": {
      const l = leaveById();
      if (actor.role === "therapist" && l.therapistId !== actor.therapistId)
        throw new FlowError("This isn't yours");
      fileIn(a.file);
      l.certificateNeeded = false;
      notify(s, "admin", "Medical certificate added", person(s, l.therapistId).name);
      return "Certificate added. Only HR can see it.";
    }

    /* Changes of hours. */
    case "hours.request": {
      const t = subject(s, a, actor);
      const week = hoursIn(a.week);
      const fromD = num(a, "fromD");
      const ongoing = a.ongoing !== false;
      const toD = ongoing ? null : num(a, "toD");
      if (fromD < 1) throw new FlowError("Choose a start date from tomorrow");
      if (toD !== null && toD < fromD) throw new FlowError("The end date is before the start");
      const reason = str(a, "reason").trim();
      if (!reason) throw new FlowError("Add a reason for HR");
      const changes = describeWeekChange(weekOn(t, fromD), week);
      if (!changes.length) throw new FlowError("Nothing has changed yet");
      if (s.hoursRequests.some((h) => h.therapistId === t.id && h.status === "pending"))
        throw new FlowError("A change of hours is already waiting for HR. Withdraw it first.");
      s.hoursRequests.unshift({
        id: uid("HR"),
        therapistId: t.id,
        week,
        ongoing,
        fromD,
        toD,
        reason: reason.slice(0, 300),
        summary: changes.map((c) => c.replace(/ instead of .*/, "")).join(", "),
        askedD: 0,
        status: "pending",
      });
      notify(s, "admin", "Change of hours", `${t.name}: ${changes[0] ?? ""}`);
      audit(
        s,
        actor,
        "Asked to change hours",
        "available",
        "Working hours",
        t.name,
        changes[0] ?? "",
      );
      return "Sent to HR. Your current hours stay until they approve.";
    }
    case "hours.withdraw": {
      const h = s.hoursRequests.find((x) => x.id === str(a, "id"));
      if (!h || h.status !== "pending") throw new FlowError("Request not found");
      if (actor.role === "therapist" && h.therapistId !== actor.therapistId)
        throw new FlowError("This isn't yours");
      s.hoursRequests = s.hoursRequests.filter((x) => x.id !== h.id);
      return "Request withdrawn. Your hours haven't changed.";
    }
    case "hours.approve": {
      adminOnly(actor);
      const h = s.hoursRequests.find((x) => x.id === str(a, "id"));
      if (!h || h.status !== "pending") throw new FlowError("Request not found");
      const t = person(s, h.therapistId);
      const rows = hoursRequestVisits(s, h);
      h.status = "approved";
      h.decidedBy = actor.name;
      t.weekChanges.push({ fromD: h.fromD, toD: h.toD, week: h.week });
      // One request per regular visit: admin offers the family one new regular time.
      for (const { visit, all } of rows) {
        visitToChange(s, visit, {
          cause: "hours",
          words: `${firstName(t.name)}'s hours change from ${dayShort(h.fromD)}. ${visit.repeat ? `This regular visit (${visit.repeat})` : "This visit"} needs a new time.`,
          via: "Change of hours",
          asked: visit.repeat ? "A new regular time" : "Another time",
        });
        for (const v of all) v.changeRequested = true;
      }
      notify(
        s,
        t.id,
        "Change of hours approved",
        `${h.summary} from ${dayShort(h.fromD)}. ${rows.length ? "Admin offers your families new times." : ""}`,
      );
      audit(s, actor, "Approved change of hours", "healthy", "Working hours", t.name, h.summary);
      s.doneToday += 1;
      return rows.length
        ? `Approved. ${count(rows.length, "visit")} sent to Change requests.`
        : `Approved. ${firstName(t.name)} is told.`;
    }
    case "hours.decline": {
      adminOnly(actor);
      const h = s.hoursRequests.find((x) => x.id === str(a, "id"));
      if (!h || h.status !== "pending") throw new FlowError("Request not found");
      const reason = str(a, "reason").trim();
      if (!reason) throw new FlowError("Give a reason the therapist will see");
      h.status = "declined";
      h.decidedBy = actor.name;
      h.declineReason = reason;
      notify(s, h.therapistId, "Change of hours not approved", reason);
      s.doneToday += 1;
      return "Declined. Their current hours stay.";
    }

    /* Registration and checks. */
    case "check.send": {
      const t = subject(s, a, actor);
      const kind = str(a, "kind") as CheckKind;
      if (!checkOf(t, kind) && !requiredChecks(t).includes(kind) && kind !== "manual")
        throw new FlowError("Choose which check this is for");
      const detail = str(a, "detail").trim();
      const expiryD = num(a, "expiryD");
      if (!detail) throw new FlowError("Add the number");
      if (expiryD <= 0) throw new FlowError("The new expiry date must be in the future");
      const doc = fileIn(a.file);
      let c = checkOf(t, kind);
      if (!c) {
        c = { kind, detail: "", expiryD: null, state: "missing" };
        t.checks.push(c);
      }
      if (c.state === "verified") c.renewal = { detail, expiryD, file: doc, sentD: 0 };
      else Object.assign(c, { detail, expiryD, file: doc, state: "review", sentD: 0 });
      c.rejectReason = undefined;
      const name = checkName(kind, t.discipline);
      log(t, `${name} sent for review`, "Waiting for the clinical lead");
      notify(s, "lead", "Document to verify", `${t.name}: ${name}`);
      notify(s, "admin", "Document to verify", `${t.name}: ${name}`);
      // Everything asked for has arrived: an invited person moves to Pending verification.
      if (
        t.status === "invited" &&
        requiredChecks(t).every((k) => (checkOf(t, k)?.state ?? "missing") !== "missing")
      )
        t.status = "pending";
      return `Sent to ${CLINICAL_LEAD} for review`;
    }
    case "check.verify": {
      if (!actor.canVerify) throw new FlowError("Only the clinical lead can verify");
      const t = person(s, str(a, "therapistId"));
      const kinds = Array.isArray(a.kinds) ? (a.kinds as CheckKind[]) : [];
      const done = t.checks.filter(
        (c) => kinds.includes(c.kind) && (c.state === "review" || c.renewal),
      );
      if (!done.length) throw new FlowError("Choose at least one document to verify");
      for (const c of done) {
        if (c.renewal) {
          c.detail = c.renewal.detail.replace(/ · renewed$/, "");
          c.expiryD = c.renewal.expiryD;
          c.file = c.renewal.file;
          c.renewal = undefined;
        }
        c.state = "verified";
        c.checkedBy = actor.name;
        c.checkedD = 0;
        c.askedD = undefined;
        c.remindedD = undefined;
        c.rejectReason = undefined;
      }
      const ready = requiredChecks(t).every(
        (k) => k === "blue-card" || ["verified", "renew"].includes(checkLook(checkOf(t, k))),
      );
      const activated = t.status === "pending" && ready;
      if (activated) {
        t.status = "active";
        const main = t.services[0];
        if (main) main.ok = true;
      }
      const blocked = blockedVisits(s, t);
      const sent = ready ? sendBlocked(s, t) : 0;
      log(
        t,
        `${count(done.length, "check")} verified by ${actor.name}`,
        "Current until each expiry",
      );
      notify(
        s,
        t.id,
        activated ? "You're ready to be booked" : "Checks verified",
        `${count(done.length, "document")} verified by ${actor.name}.${blocked.length ? " Visits with children wait for your Blue Card." : ""}`,
      );
      notify(s, "admin", "Checks verified", `${t.name}: ${count(done.length, "document")}`);
      audit(
        s,
        actor,
        "Verified checks",
        "healthy",
        "Registration and checks",
        t.name,
        count(done.length, "document"),
      );
      s.doneToday += 1;
      return `${count(done.length, "document")} verified${activated ? `. ${firstName(t.name)} can be booked` : ""}${sent ? `. ${count(sent, "visit")} sent to Change requests` : ""}.`;
    }
    case "check.reject": {
      if (!actor.canVerify) throw new FlowError("Only the clinical lead can reject a document");
      const t = person(s, str(a, "therapistId"));
      const c = checkOf(t, str(a, "kind") as CheckKind);
      const reason = str(a, "reason").trim();
      if (!c || !(c.state === "review" || c.renewal)) throw new FlowError("Nothing to review");
      if (!reason) throw new FlowError("Give a reason the therapist will see");
      if (c.renewal) c.renewal = undefined;
      else c.state = "rejected";
      c.rejectReason = reason;
      const name = checkName(c.kind, t.discipline);
      log(t, `${name} not accepted`, reason);
      notify(s, t.id, `${name} not accepted`, `${reason} Please upload a new copy.`);
      audit(s, actor, "Rejected a document", "over", name, t.name, reason);
      return `Rejected. ${firstName(t.name)} is asked for a new copy.`;
    }
    case "check.ask": {
      adminOnly(actor);
      const t = person(s, str(a, "therapistId"));
      const c = checkOf(t, str(a, "kind") as CheckKind);
      if (!c) throw new FlowError("Check not found");
      c.askedD = 0;
      const name = checkName(c.kind, t.discipline);
      log(t, `${name} asked for`, `By ${actor.name}`);
      notify(s, t.id, `Please send your ${name}`, "Add it in My profile, Registration and checks.");
      return `${firstName(t.name)} is asked for their ${name}`;
    }
    case "check.toChanges": {
      adminOnly(actor);
      const t = person(s, str(a, "therapistId"));
      const n = sendBlocked(s, t);
      return n
        ? `${count(n, "visit")} sent to Change requests`
        : "Those visits are already in Change requests";
    }

    /* Closures and opening hours. */
    case "closure.save": {
      adminOnly(actor);
      const name = str(a, "name").trim();
      if (!name) throw new FlowError("Give the closure a name");
      const fromD = num(a, "fromD");
      const toD = typeof a.toD === "number" ? a.toD : fromD;
      if (fromD < 0) throw new FlowError("Choose today or a later day");
      if (toD < fromD) throw new FlowError("The last day is before the first");
      const fromMin = typeof a.fromMin === "number" ? a.fromMin : undefined;
      const c: Closure = {
        id: uid("CL"),
        name: name.slice(0, 80),
        fromD,
        toD,
        fromMin,
        scope: scopeIn(a.scope),
        message: str(a, "message").slice(0, 400),
        moved: 0,
      };
      const hit = visitsInClosure(s, c);
      s.closures.push(c);
      for (const v of hit) {
        visitToChange(s, v, {
          cause: "closure",
          words: c.message || `Medisense is closed: ${c.name}.`,
          via: "Closure",
          asked: "Another day",
        });
        if (v.patientId) notify(s, v.patientId, "Your visit needs a new time", c.message || c.name);
      }
      c.moved = hit.length;
      c.toldD = hit.length ? 0 : undefined;
      audit(s, actor, "Added a closure", "watch", c.name, "", dayYear(fromD));
      return hit.length
        ? `Closure saved. ${count(hit.length, "visit")} sent to Change requests.`
        : "Closure saved. No visits were booked.";
    }
    case "closure.remove": {
      adminOnly(actor);
      const id = str(a, "id");
      s.closures = s.closures.filter((c) => c.id !== id);
      return "Closure removed. Those times can be booked again.";
    }
    case "openHours.save": {
      adminOnly(actor);
      s.openHours = hoursIn(a.week);
      return "Opening hours saved";
    }

    /* People joining, changing and leaving. */
    case "therapist.draft": {
      adminOnly(actor);
      s.newTherapist = (a.form as Record<string, unknown>) ?? undefined;
      return "Draft saved";
    }
    case "therapist.invite": {
      adminOnly(actor);
      const name = str(a, "name").trim().replace(/\s+/g, " ");
      const email = str(a, "email").trim().toLowerCase();
      if (!/^\S+ \S+/.test(name)) throw new FlowError("Add their first and last name");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FlowError("Add a work email");
      if (
        s.therapists.some((t) => t.email === email || t.name.toLowerCase() === name.toLowerCase())
      )
        throw new FlowError("Someone with this name or email is already on the team");
      const discipline = DISCIPLINES.find((d) => d === a.discipline);
      const area = a.area === "South" ? "South" : "North";
      if (!discipline) throw new FlowError("Choose their therapy");
      const programs = PROGRAMS.filter((p) => (a.programs as Program[] | undefined)?.includes(p));
      const places = PLACES.filter((p) => (a.places as Place[] | undefined)?.includes(p));
      if (!programs.length) throw new FlowError("Choose at least one program");
      if (!places.length) throw new FlowError("Choose where they see patients");
      const children = programs.includes("Early Childhood") || places.includes("School");
      const settings = PLACES.map((place) => ({
        place,
        ok: places.includes(place),
        rule: place === "Telehealth" ? "Anywhere in Queensland" : regionLabel(area),
      }));
      const extra = Array.isArray(a.services) ? (a.services as string[]) : [];
      const limit = Math.max(1, Math.min(60, num(a, "limit")));
      const highest = Math.max(0, ...s.therapists.map((t) => Number(t.staffId.slice(4)) || 0));
      const t: Therapist = {
        id: name
          .toLowerCase()
          .replace(/[^a-z ]/g, "")
          .replace(/\s+/g, "-"),
        name,
        initials: name
          .split(" ")
          .map((x) => x[0] ?? "")
          .join("")
          .slice(0, 2)
          .toUpperCase(),
        discipline,
        area,
        base: optStr(a, "base")?.trim() || regionLabel(area),
        children,
        programs,
        covers: [],
        strengths: [],
        staffId: optStr(a, "staffId") ?? `STF-${String(highest + 1).padStart(4, "0")}`,
        email,
        phone: optStr(a, "phone")?.trim() ?? "",
        level: a.level === "Graduate" || a.level === "Senior" ? a.level : "Clinician",
        employment: optStr(a, "employment") ?? "Employee · full time",
        startD: num(a, "startD"),
        supervisor: optStr(a, "supervisor") ?? CLINICAL_LEAD,
        status: "invited",
        week: hoursIn(a.week),
        weekChanges: [],
        maxDrive: 25,
        maxVisits: 6,
        sessionMin: 60,
        reviewMin: 90,
        settings,
        services: [SERVICE_NAME[discipline], ...extra].map((x) => ({ name: x, ok: false })),
        caseload: 0,
        limit,
        room: limit,
        mix: [],
        checks: requiredChecks({ children, programs, settings }).map((kind) => ({
          kind,
          detail: "Not uploaded",
          expiryD: null,
          state: "missing" as const,
          askedD: 0,
        })),
        leave: { annual: { left: 20, of: 20 }, personal: { left: 10, of: 10 }, training: 0 },
        history: [{ text: `Invited by ${actor.name}`, sub: email, d: 0 }],
        onboarding: [
          { label: "All checks verified", done: false },
          { label: "Portal tour and note-writing training", done: false },
          {
            label: `Shadow 2 visits with ${firstName(optStr(a, "supervisor") ?? CLINICAL_LEAD)}`,
            done: false,
          },
          { label: "Laptop and phone set up", done: false },
        ],
      };
      s.therapists.push(t);
      s.newTherapist = undefined;
      audit(
        s,
        actor,
        "Invited a therapist",
        "available",
        t.staffId,
        name,
        `Starts ${dayYear(t.startD)}`,
      );
      return `Invite sent to ${name}. They can't be booked until ${CLINICAL_LEAD} verifies their checks.`;
    }
    case "therapist.onboard": {
      adminOnly(actor);
      const t = person(s, str(a, "therapistId"));
      const item = t.onboarding?.[num(a, "index")];
      if (!item) throw new FlowError("Item not found");
      item.done = bool(a, "done");
      return "";
    }
    case "therapist.status": {
      adminOnly(actor);
      const t = person(s, str(a, "therapistId"));
      const to = str(a, "status");
      if (t.status !== "active" && t.status !== "paused")
        throw new FlowError(
          "Only the clinical lead can make them active, by verifying their checks",
        );
      if (to !== "active" && to !== "paused") throw new FlowError("Choose a status");
      t.status = to;
      log(
        t,
        to === "paused" ? "New patients paused" : "Taking new patients again",
        `By ${actor.name}`,
      );
      return to === "paused"
        ? `${firstName(t.name)} isn't offered new patients. Booked visits stay.`
        : `${firstName(t.name)} is offered new patients again`;
    }
    case "therapist.edit": {
      adminOnly(actor);
      const t = person(s, str(a, "therapistId"));
      if (typeof a.limit === "number") {
        if (a.limit < t.caseload)
          throw new FlowError(
            `They already have ${t.caseload} patients. Choose ${t.caseload} or more.`,
          );
        t.limit = a.limit;
        t.room = t.limit - t.caseload;
      }
      if (typeof a.maxDrive === "number") t.maxDrive = a.maxDrive;
      if (typeof a.maxVisits === "number") t.maxVisits = a.maxVisits;
      if (typeof a.base === "string" && a.base.trim()) t.base = a.base.trim();
      if (Array.isArray(a.programs))
        t.programs = PROGRAMS.filter((p) => (a.programs as Program[]).includes(p));
      if (Array.isArray(a.places))
        t.settings = t.settings.map((x) => ({ ...x, ok: (a.places as Place[]).includes(x.place) }));
      if (Array.isArray(a.programs) || Array.isArray(a.places)) {
        // A new program or setting can need a check they haven't sent.
        for (const kind of requiredChecks(t))
          if (!checkOf(t, kind))
            t.checks.push({
              kind,
              detail: "Not uploaded",
              expiryD: null,
              state: "missing",
              askedD: 0,
            });
      }
      log(t, "Staff record updated", `By ${actor.name}`);
      audit(s, actor, "Edited staff record", "neutral", t.staffId, t.name, "");
      return "Saved";
    }
    case "therapist.leaving": {
      adminOnly(actor);
      const t = person(s, str(a, "therapistId"));
      const lastD = num(a, "lastD");
      if (lastD < 0) throw new FlowError("Choose today or a later day");
      const given = (Array.isArray(a.handover) ? a.handover : []) as {
        patient: string;
        therapistId: string | null;
      }[];
      const list = handoverList(s, t);
      const handover = list.map((h) => ({
        patient: h.patient,
        therapistId: given.find((g) => g.patient === h.patient)?.therapistId ?? null,
      }));
      const plan = { lastD, reason: str(a, "reason").slice(0, 200), handover };
      if (!bool(a, "confirm")) {
        t.leaving = { ...plan, status: "draft" };
        return "Saved for later. Nothing has changed yet.";
      }
      const open = handover.filter((h) => !h.therapistId);
      if (open.length)
        throw new FlowError(`Choose a therapist for ${open.map((h) => h.patient).join(", ")}`);
      if (!plan.reason.trim()) throw new FlowError("Add a reason for HR");
      t.leaving = { ...plan, status: "confirmed" };
      let toChanges = 0;
      for (const h of handover) {
        const to = person(s, h.therapistId ?? undefined);
        const later = s.visits
          .filter(
            (v) =>
              v.therapistId === t.id &&
              v.patient === h.patient &&
              v.d > lastD &&
              v.status === "booked",
          )
          .sort((x, y) => x.d - y.d);
        for (const v of later)
          if (!handTo(s, v, to)) {
            visitToChange(s, v, {
              cause: "leave",
              kind: "therapist",
              words: `${t.name} is leaving. ${to.name} isn't free at this time.`,
              via: "Therapist leaving",
              asked: `Another time with ${to.name}`,
            });
            toChanges += 1;
          }
        to.caseload += 1;
        to.room = Math.max(0, to.limit - to.caseload);
        const pt = s.patients.find((x) => x.name === h.patient && x.therapistId === t.id);
        if (pt) {
          pt.therapistId = to.id;
          notify(
            s,
            pt.id,
            "Your new therapist",
            `${to.name} sees you from ${dayShort(addBusinessDays(lastD, 1))}`,
          );
        }
        notify(
          s,
          to.id,
          "New patient from a colleague",
          `${h.patient} moves to you from ${dayShort(addBusinessDays(lastD, 1))}. ${t.name} is leaving.`,
        );
        for (const x of s.tasks)
          if (!x.done && x.owner === t.name && x.source === "Task" && x.title.includes(h.patient))
            x.owner = to.name;
      }
      notify(s, "lead", `${t.name} is leaving`, `Last day ${dayYear(lastD)}`);
      log(t, "Leaving Medisense", `Last day ${dayYear(lastD)}`);
      audit(
        s,
        actor,
        "Confirmed leaving",
        "watch",
        t.staffId,
        t.name,
        `Last day ${dayYear(lastD)}`,
      );
      s.doneToday += 1;
      return `Confirmed. ${count(handover.length, "patient")} handed over${toChanges ? `; ${count(toChanges, "visit")} in Change requests` : ""}.`;
    }
    default:
      throw new FlowError(`Unknown action ${a.type}`);
  }
}

/** Sends every visit a therapist isn't cleared for to Change requests, to cover or move. */
function sendBlocked(s: FlowState, t: Therapist) {
  let n = 0;
  for (const v of blockedVisits(s, t))
    if (
      visitToChange(s, v, {
        cause: "check",
        kind: "therapist",
        words: `${firstName(t.name)} can't do this visit until a check is verified.`,
        via: "Registration and checks",
        asked: "Another therapist, or a later time",
      })
    )
      n += 1;
  return n;
}
