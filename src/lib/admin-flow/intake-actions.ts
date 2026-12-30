import {
  audit,
  bool,
  FlowError,
  num,
  optStr,
  refOf,
  str,
  task,
  uid,
  type Actor,
  type FlowAction,
} from "./action-kit";
import { compareRows, flagDuplicates, matchesFor, type Match } from "./referral-duplicates";
import { blankAnswers, FIELD_KEYS, formFrom, missingFrom, type Answers } from "./referral-fields";
import { MESSAGE_KEYS, queueMessage, templateProblem } from "./referrer-messages";
import { clock, dayShort, nowMin } from "./time";
import type {
  FlowState,
  IntakeEmail,
  IntakeFields,
  IntakeFile,
  MessageKey,
  Referral,
} from "./types";

type Apply = (s: FlowState, a: FlowAction, actor: Actor) => string;

const emailOf = (s: FlowState, id: string) => {
  const e = s.intakeEmails?.find((x) => x.id === id);
  if (!e) throw new FlowError("Email not found");
  return e;
};

/** The answers a screen sends, with anything unknown left out. */
function answersIn(a: FlowAction): Answers {
  const given = (a.answers ?? {}) as Record<string, unknown>;
  const out = blankAnswers();
  for (const k of FIELD_KEYS) {
    const v = given[k];
    if (typeof v === "string") out[k] = v.slice(0, 2000);
  }
  return out;
}

const targetOf = (s: FlowState, r: Referral, key: string): Match => {
  const m = matchesFor(s, r).find((x) => `${x.kind}:${x.id}` === key);
  if (!m) throw new FlowError("That match isn't there any more. Refresh and look again.");
  return m;
};

const say = (r: Referral, text: string) => r.activity.push({ text, d: 0, min: nowMin() });

/** Fills the gaps on the existing referral from the new one, and takes the changes admin picked. */
function mergeInto(ex: Referral, r: Referral, take: Set<string>, actor: Actor) {
  const rows = compareRows(r, { kind: "referral", id: ex.id, referral: ex });
  const takes = (key: string) => {
    const row = rows.find((x) => x.key === key);
    return !!row && (row.result === "Fills a gap" || (row.result === "Different" && take.has(key)));
  };
  if (takes("name")) Object.assign(ex, { first: r.first, last: r.last });
  if (takes("dob")) Object.assign(ex, { dob: r.dob, age: r.age });
  if (takes("phone")) ex.bookingContact.phone = r.bookingContact.phone;
  if (takes("medicare")) ex.medicare = r.medicare;
  if (takes("address"))
    Object.assign(ex, { address: r.address, suburb: r.suburb, postcode: r.postcode });
  if (takes("contact"))
    Object.assign(ex.bookingContact, {
      name: r.bookingContact.name,
      relation: r.bookingContact.relation,
    });
  if (takes("program")) ex.program = r.program;
  if (takes("planLine")) ex.planLine = r.planLine;
  if (takes("diagnosis")) ex.diagnosis = r.diagnosis;
  if (takes("goals")) ex.goals = r.goals;
  if (takes("referrer")) Object.assign(ex, { referrer: r.referrer, cameBy: r.cameBy });
  // A new safety note is never dropped, whichever details were kept.
  if (r.behaviours && r.behaviours !== ex.behaviours) {
    ex.behaviours = [ex.behaviours, r.behaviours].filter(Boolean).join("; ");
    ex.clinicalCheck = undefined;
  }
  if (r.risk && r.risk !== ex.risk) {
    ex.risk = [ex.risk, r.risk].filter(Boolean).join("; ");
    ex.clinicalCheck = undefined;
  }
  const added = r.services.filter((x) => !ex.services.some((y) => y.discipline === x.discipline));
  ex.services.push(...added);
  ex.documents.push(...r.documents);
  ex.fileKeys = [...new Set([...(ex.fileKeys ?? []), ...(r.fileKeys ?? [])])];
  ex.emailId ??= r.emailId;
  ex.comments = [ex.comments, r.comments].filter(Boolean).join("\n") || undefined;
  const left = rows.filter((x) => x.result === "Different" && !take.has(x.key));
  say(
    ex,
    `${r.id} added by ${actor.name} (${r.channel.toLowerCase()}, ${r.referrer.name || "no referrer"})${
      added.length ? ` · new: ${added.map((x) => x.discipline).join(", ")}` : ""
    }`,
  );
  for (const row of left)
    say(ex, `Kept ${row.label.toLowerCase()} “${row.existing}”; ${r.id} said “${row.incoming}”`);
  return added;
}

/** What a referral still needs, worked out again after details were added. */
function recheck(r: Referral) {
  const has: [RegExp, boolean][] = [
    [/date of birth/i, !!r.dob && !!r.first && !!r.last],
    [/address/i, !!r.suburb && /^4\d{3}$/.test(r.postcode)],
    [/booking contact|who books|mobile/i, !!r.bookingContact.name && !!r.bookingContact.phone],
    [/support|therapy/i, r.services.length > 0],
    [/number|code|funding/i, !!r.planLine],
  ];
  const found = (label: string) => has.some(([re, ok]) => ok && re.test(label));
  r.checks = r.checks.map((c) => (c.ok !== true && found(c.label) ? { ...c, ok: true } : c));
  r.pills = r.pills.filter((p) => p.tone !== "watch" || !found(p.label));
}

/** Getting referrals in: emails, phone calls, duplicates and messages. Undefined when not its own. */
export function applyIntakeAction(
  s: FlowState,
  a: FlowAction,
  actor: Actor,
  apply: Apply,
): string | undefined {
  switch (a.type) {
    /* Email. */
    case "system.email":
    case "email.add": {
      const from = (a.from ?? {}) as Record<string, unknown>;
      const e: IntakeEmail = {
        id: optStr(a, "id") ?? uid("EM"),
        from: { name: String(from.name ?? ""), email: String(from.email ?? "") },
        subject: optStr(a, "subject")?.trim() || "(no subject)",
        body: str(a, "body"),
        via: a.via === "Fax" ? "Fax" : "Email",
        receivedD: 0,
        receivedMin: nowMin(),
        files: Array.isArray(a.files) ? (a.files as IntakeFile[]) : [],
        fields: (a.fields ?? {}) as IntakeFields,
        readBy: "rules",
        status: "waiting",
      };
      if (!e.body.trim() && !e.files.length) throw new FlowError("Paste the email first");
      if (s.intakeEmails?.some((x) => x.id === e.id)) return "Already here";
      // A reply about a referral we asked about joins it, instead of starting another.
      const ref = /\bREF-\d{4,}\b/.exec(e.subject)?.[0];
      const about = ref ? s.referrals.find((r) => r.id === ref) : undefined;
      if (about) {
        about.documents.push(
          {
            name: `Email: ${e.subject}`,
            meta: `from ${e.from.name || e.from.email}`,
            kind: "email",
          },
          ...e.files.map((f) => ({ name: f.name, meta: f.size, kind: "file" as const })),
        );
        say(about, `Reply from ${e.from.name || e.from.email}: ${e.body.trim().slice(0, 240)}`);
        if (about.stage === "needs-info") {
          about.stage = "needs-review";
          about.waitNote = "referrer replied";
          say(about, "Moved to Needs review automatically: check the reply");
        }
        s.intakeEmails = [
          { ...e, status: "saved", referralId: about.id, by: "Automation" },
          ...(s.intakeEmails ?? []),
        ];
        return `Added to ${about.first} ${about.last}'s referral`;
      }
      s.intakeEmails = [e, ...(s.intakeEmails ?? [])];
      return "Added to To check";
    }
    case "system.emailRead": {
      const e = emailOf(s, str(a, "id"));
      if (e.status !== "waiting") return "";
      e.fields = a.fields as IntakeFields;
      e.readBy = "ai";
      return "";
    }
    case "email.notReferral": {
      const e = emailOf(s, str(a, "id"));
      if (e.status !== "waiting") throw new FlowError("This email has already been dealt with");
      e.status = "not-referral";
      e.by = actor.name;
      audit(
        s,
        actor,
        "Not a referral",
        "muted",
        e.id,
        "",
        `Email from ${e.from.email || e.from.name}`,
      );
      return "Taken out of To check. The email is kept.";
    }
    case "email.restore": {
      const e = emailOf(s, str(a, "id"));
      if (e.status !== "not-referral") throw new FlowError("This email is already a referral");
      e.status = "waiting";
      e.by = undefined;
      return "Back in To check";
    }
    case "email.callTask": {
      const e = emailOf(s, str(a, "id"));
      const answers = answersIn(a);
      const who = [answers.first, answers.last].filter(Boolean).join(" ") || e.from.name;
      const need = missingFrom(answers, e.via).map((m) => m.label.toLowerCase());
      task(
        s,
        `Call ${who}${answers.contactPhone ? ` on ${answers.contactPhone}` : ""}${need.length ? `: ${need.join(", ")}` : ""}`,
        actor.name,
        0,
        e.id,
      );
      return `Task made: call ${who}`;
    }
    case "email.save": {
      const e = emailOf(s, str(a, "id"));
      if (e.status !== "waiting") throw new FlowError("This email has already been saved");
      const answers = answersIn(a);
      const missing = missingFrom(answers, e.via);
      const ask = bool(a, "ask");
      if (!ask && missing.length)
        throw new FlowError(`Still missing: ${missing.map((m) => m.label).join(", ")}`);
      apply(
        s,
        {
          type: "referral.add",
          form: formFrom(answers, { channel: e.via, owner: actor.name }),
          receivedD: e.receivedD,
          receivedMin: e.receivedMin,
          emailId: e.id,
          liveMatches: a.liveMatches,
        },
        actor,
      );
      const r = s.referrals[0];
      if (!r) throw new FlowError("The referral wasn't saved");
      r.documents = [
        { name: `Email: ${e.subject}`, meta: "saved with the referral", kind: "email" },
        ...e.files.map((f) => ({
          name: f.name,
          meta: `attachment · ${f.size}`,
          kind: "file" as const,
        })),
      ];
      Object.assign(e, { status: "saved", referralId: r.id, by: actor.name });
      audit(
        s,
        actor,
        "Checked",
        "healthy",
        `Referral ${r.id}`,
        `${r.first} ${r.last}`,
        "Read from an email",
      );
      if (ask) {
        r.stage = "needs-info";
        r.waitNote = `asked ${dayShort(0)} ${clock(nowMin())}`;
        queueMessage(s, "info", r, {
          items: missing.map((m) => m.label),
          email: optStr(a, "reply"),
        });
        return `${r.id} saved to Needs info. ${r.referrer.name || "The referrer"} is asked.`;
      }
      return `${r.id} saved to Needs review`;
    }

    /* Phone. */
    case "referral.phone": {
      const answers = answersIn(a);
      if (!bool(a, "consent")) throw new FlowError("Tick that the patient agrees to be referred");
      const minutes = Math.max(1, Math.round((typeof a.seconds === "number" ? a.seconds : 0) / 60));
      const message = apply(
        s,
        {
          type: "referral.add",
          form: formFrom(answers, {
            channel: "Phone call",
            owner: actor.name,
            comments: optStr(a, "notes"),
            consent: true,
          }),
          liveMatches: a.liveMatches,
        },
        actor,
      );
      const r = s.referrals[0];
      if (!r) throw new FlowError("The referral wasn't saved");
      say(r, `Call taken by ${actor.name} · ${minutes} min · agreed to be referred by phone`);
      return message.startsWith("Saved to")
        ? `${r.id} saved to ${r.stage === "needs-info" ? "Needs info" : "Needs review"}`
        : message;
    }
    case "referral.sendForm": {
      const phone = str(a, "phone");
      audit(s, actor, "Form link", "neutral", "Referral form", "", `For ${phone}`);
      return "";
    }

    case "referral.clinicalCheck": {
      if (!actor.canTriage) throw new FlowError("Only the clinical lead can record this check");
      const r = refOf(s, str(a, "id"));
      if (!r.behaviours && !r.risk)
        throw new FlowError("This referral doesn't need a clinical check");
      const note = optStr(a, "note")?.trim() ?? "";
      if (!note) throw new FlowError("Write what you checked");
      r.clinicalCheck = { by: actor.name, min: nowMin(), note };
      say(r, `Clinical check done by ${actor.name}`);
      audit(
        s,
        actor,
        "Clinical check",
        "healthy",
        `Referral ${r.id}`,
        `${r.first} ${r.last}`,
        note,
      );
      return "Clinical check recorded. The decision can be made now.";
    }

    /* Duplicates. */
    case "referral.merge": {
      const r = refOf(s, str(a, "id"));
      if (r.stage !== "needs-review" && r.stage !== "needs-info")
        throw new FlowError("Only a referral still being checked can be added to another");
      const m = targetOf(s, r, str(a, "target"));
      const take = new Set(Array.isArray(a.take) ? (a.take as string[]) : []);
      if (m.kind === "referral") {
        const ex = m.referral;
        const added = mergeInto(ex, r, take, actor);
        // A new service hasn't been decided, so the whole referral is looked at again.
        if (added.length && ex.stage !== "needs-info") ex.stage = "needs-review";
        recheck(ex);
        if (ex.stage === "needs-info" && !ex.pills.some((p) => p.tone === "watch")) {
          ex.stage = "needs-review";
          ex.waitNote = "details arrived";
        }
        s.merged = [
          { id: r.id, into: ex.id, byName: actor.name, d: 0, copy: structuredClone(r) },
          ...(s.merged ?? []),
        ];
        s.referrals = s.referrals.filter((x) => x.id !== r.id);
        // Only once the joined one is gone, or it would be flagged as its own duplicate.
        flagDuplicates(s, ex);
        for (const x of s.intakeEmails ?? []) if (x.referralId === r.id) x.referralId = ex.id;
        for (const x of s.sentMessages ?? []) if (x.referralId === r.id) x.referralId = ex.id;
        audit(
          s,
          actor,
          "Added to referral",
          "healthy",
          `Referral ${ex.id}`,
          `${ex.first} ${ex.last}`,
          `${r.id} joined it`,
        );
        s.doneToday += 1;
        return `${r.id} was added to ${ex.id}`;
      }
      // An existing patient: the referral stays, as a new request on their record.
      if (m.kind === "patient") {
        r.patientId = m.patient.id;
        r.liveClientId = m.patient.liveClientId;
      } else r.liveClientId = m.record.id;
      r.notSame = [...(r.notSame ?? []), ...matchesFor(s, r).map((x) => `${x.kind}:${x.id}`)];
      flagDuplicates(s, r);
      r.pills = [{ label: "Existing patient", tone: "neutral" }, ...r.pills];
      say(r, `Joined to ${m.name}'s record by ${actor.name}`);
      audit(s, actor, "Matched to patient", "healthy", `Referral ${r.id}`, m.name, "Same person");
      s.doneToday += 1;
      return `${r.id} is now a new request for ${m.name}`;
    }
    case "referral.separate":
    case "referral.notSame": {
      const r = refOf(s, str(a, "id"));
      const m = targetOf(s, r, str(a, "target"));
      const reason = optStr(a, "reason")?.trim() ?? "";
      if (a.type === "referral.separate" && !reason)
        throw new FlowError("Say why it stays a separate referral");
      r.notSame = [...new Set([...(r.notSame ?? []), `${m.kind}:${m.id}`])];
      flagDuplicates(s, r);
      say(
        r,
        a.type === "referral.separate"
          ? `Kept separate from ${m.name} (${m.id}) by ${actor.name}: ${reason}`
          : `${actor.name} checked: not the same person as ${m.name} (${m.id})`,
      );
      return a.type === "referral.separate"
        ? "Kept as a separate referral"
        : "Remembered: not the same person";
    }

    /* Messages. */
    case "message.edit": {
      const key = str(a, "key") as MessageKey;
      if (!MESSAGE_KEYS.includes(key)) throw new FlowError("Choose a message");
      const next = {
        on: bool(a, "on"),
        subject: str(a, "subject"),
        email: str(a, "email"),
        text: str(a, "text"),
      };
      const problem = templateProblem(next);
      if (problem) throw new FlowError(problem);
      s.messageSettings = { ...s.messageSettings, [key]: next };
      audit(
        s,
        actor,
        "Changed message",
        "neutral",
        "Referral messages",
        "",
        `${key} · ${next.on ? "on" : "off"}`,
      );
      return "Message saved";
    }
    case "message.approve":
    case "message.stop": {
      const m = s.sentMessages?.find((x) => x.id === str(a, "id"));
      if (!m || m.state !== "to-check")
        throw new FlowError("This message has already been dealt with");
      const r = s.referrals.find((x) => x.id === m.referralId);
      if (a.type === "message.stop") {
        m.state = "stopped";
        if (r) say(r, `Not accepted message stopped by ${actor.name}`);
        return "The message won't be sent";
      }
      const body = optStr(a, "body")?.trim();
      if (body) m.email.body = body;
      Object.assign(m, { state: "going", d: 0, min: nowMin() });
      if (r) say(r, `Not accepted message approved by ${actor.name}`);
      return "Approved. It goes now.";
    }
    case "system.messageStatus": {
      const m = s.sentMessages?.find((x) => x.id === str(a, "id"));
      if (!m) return "";
      const status = str(a, "status");
      if (status === "opened") {
        m.email.openedD ??= 0;
        m.email.openedMin ??= num(a, "min");
        return "";
      }
      if (status === "sending" || status === "sent" || status === "failed" || status === "waiting")
        m.email.status = status;
      if (status === "no-service") m.email.status = status;
      if (status === "sent" || status === "failed" || status === "no-service") m.state = "done";
      return "";
    }
    default:
      return undefined;
  }
}
