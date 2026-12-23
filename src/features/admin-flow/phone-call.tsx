"use client";

import {
  Circle,
  CircleCheck,
  FileSignature,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  WalletCards,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass, Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { FUNDING_LABEL } from "@/lib/admin-flow/intake";
import { regionLabel, regionOfSuburb } from "@/lib/admin-flow/people";
import {
  ageFrom,
  blankAnswers,
  goodPhone,
  isProgram,
  missingFrom,
  REFERRER_TYPES,
  servicesIn,
  URGENCIES,
  type Answers,
  type FieldKey,
} from "@/lib/admin-flow/referral-fields";
import {
  DISCIPLINES,
  PROGRAMS,
  SERVICE_NAME,
  type FlowState,
  type Program,
} from "@/lib/admin-flow/types";
import { MatchNote, Pills, useMatches } from "./intake-bits";
import { act } from "./use-flow";

const FUNDING_RULE: Record<Program, string> = {
  NDIS: "The NDIS number is needed, and the plan must still be current.",
  "Early Childhood": "For children under 9. The NDIS number is needed.",
  "Aged Care": "A My Aged Care referral code is needed before visits can start.",
  DVA: "DVA needs a referral from the patient's GP, and the DVA file number.",
  "Workers Comp": "The claim number and insurer are needed, and the insurer approves visits first.",
  Private: "No funding details needed. Fees are agreed before the first visit.",
};
const NOT_SURE = "not-sure";
const pills = (xs: readonly string[]) => xs.map((x) => ({ id: x, label: x }));

/** A short log filled in while the caller is on the line. */
export function PhoneCall({ state, onClose }: { state: FlowState; onClose: () => void }) {
  const router = useRouter();
  const [a, setA] = useState<Answers>(blankAnswers);
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [unsure, setUnsure] = useState({ therapy: false, funding: false });
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const set = (key: FieldKey, value: string) => setA((x) => ({ ...x, [key]: value }));
  const bind = (key: FieldKey) => ({
    value: a[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    className: inputClass,
  });
  // Family and patients book their own visits, so they aren't asked for the same details twice.
  const ownCall = a.referrerType === "Family" || a.referrerType === "Patient";
  const own = a.referrerType === "Patient";
  const answers: Answers = {
    ...a,
    referrerName: a.referrerName || (own ? `${a.first} ${a.last}`.trim() : ""),
    contactName: ownCall
      ? a.referrerName || (own ? `${a.first} ${a.last}`.trim() : "")
      : a.contactName,
    contactPhone: ownCall ? a.referrerPhone : a.contactPhone,
    contactRelation: own ? "patient" : a.contactRelation,
  };
  const matches = useMatches(state, answers);
  const missing = missingFrom(answers, "Phone call");
  const gaps = new Set(missing.map((m) => m.key));
  const services = servicesIn(a.services);
  const age = ageFrom(a.dob);
  const asks: { label: string; done: boolean }[] = [
    {
      label: "Who is calling, and their number",
      done: !!answers.referrerName && goodPhone(a.referrerPhone),
    },
    { label: "Patient's full name", done: !gaps.has("first") },
    { label: "Date of birth", done: !gaps.has("dob") },
    { label: "Suburb", done: !gaps.has("suburb") },
    { label: "Which therapy", done: !gaps.has("services") },
    { label: "Funding", done: !gaps.has("program") },
    ...(isProgram(a.program) && FUNDING_LABEL[a.program]
      ? [{ label: FUNDING_LABEL[a.program] ?? "", done: !gaps.has("fundingRef") }]
      : []),
    {
      label: "Who books visits, and their mobile",
      done: !gaps.has("contactName") && !gaps.has("contactPhone"),
    },
    { label: "Home address (can follow later)", done: !gaps.has("street") },
    { label: "The patient agrees to be referred", done: consent },
  ];
  const done = asks.filter((x) => x.done).length;
  const blocked =
    !a.first.trim() || !a.last.trim()
      ? "Add the patient's name to save."
      : !consent
        ? "Tick that the patient agrees to be referred."
        : null;

  const save = async () => {
    setBusy(true);
    const result = await act({ type: "referral.phone", answers, consent, notes, seconds });
    setBusy(false);
    if (!result) return;
    onClose();
    const r = result.state.referrals[0];
    if (r?.pills.some((p) => p.label === "Possible duplicate"))
      router.push(`/care/referrals/${r.id}/duplicate`);
  };
  const sendForm = async () => {
    const phone = a.referrerPhone;
    const text = `Hi${a.referrerName ? ` ${a.referrerName.split(" ")[0]}` : ""}, here is the Medisense referral form: ${window.location.origin}/refer. Questions: 07 3000 4100`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast("The message couldn't be copied", { tone: "error" });
      return;
    }
    if (await act({ type: "referral.sendForm", phone })) {
      toast("Message copied, ready to send", {
        detail: `No text service is connected yet. Paste it into a text to ${phone}.`,
      });
      onClose();
    }
  };

  return (
    <Sheet
      title="Log a phone call"
      description="Fill in what you can while they are on the line. Anything left goes to Needs info."
      size="drawer-form"
      fluid
      onClose={onClose}
      titleAside={
        <span
          role="timer"
          aria-label="Call time"
          className="inline-flex h-7 items-center gap-1.5 rounded-tag bg-healthy-bg px-2.5 text-small font-semibold text-healthy"
        >
          <Phone className="size-3.5" aria-hidden="true" />
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      }
      footer={
        <>
          <span className="mr-auto text-small text-ink-500">
            {blocked ??
              (missing.length
                ? `Saves to Needs info: ${missing.length} to follow up.`
                : "Saves to Needs review.")}
          </span>
          <Button disabled={!goodPhone(a.referrerPhone)} onClick={() => void sendForm()}>
            <MessageSquare className="size-4" aria-hidden="true" />
            Text our referral form instead
          </Button>
          <Button variant="primary" loading={busy} disabled={!!blocked} onClick={() => void save()}>
            Save referral
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-6">
          <Part title="Who is calling">
            <Pills
              label="Who is calling"
              options={pills(REFERRER_TYPES)}
              value={a.referrerType}
              onChange={(v) => set("referrerType", v)}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Name">
                <input {...bind("referrerName")} />
              </Field>
              <Field label="Phone">
                <input
                  type="tel"
                  {...bind("referrerPhone")}
                  placeholder="Number they called from"
                />
              </Field>
              {ownCall ? (
                !own && (
                  <Field label="Relationship">
                    <input {...bind("contactRelation")} placeholder="Mother, son, partner" />
                  </Field>
                )
              ) : (
                <Field label="Organisation">
                  <input {...bind("referrerOrg")} />
                </Field>
              )}
              <Field label="Email (for updates)">
                <input type="email" {...bind("referrerEmail")} />
              </Field>
            </div>
          </Part>

          <Part title="Patient">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="First name">
                <input {...bind("first")} />
              </Field>
              <Field label="Last name">
                <input {...bind("last")} />
              </Field>
              <Field label="Date of birth" hint={age === null ? undefined : `${age} years old`}>
                <input {...bind("dob")} placeholder="DD/MM/YYYY" inputMode="numeric" />
              </Field>
              <Field label="Suburb">
                <input {...bind("suburb")} />
              </Field>
              <Field label="Street (can follow later)">
                <input {...bind("street")} />
              </Field>
              <Field label="Postcode">
                <input {...bind("postcode")} inputMode="numeric" />
              </Field>
              {!ownCall && (
                <>
                  <Field label="Who books visits">
                    <input {...bind("contactName")} />
                  </Field>
                  <Field label="Relationship">
                    <input {...bind("contactRelation")} />
                  </Field>
                  <Field label="Their mobile">
                    <input type="tel" {...bind("contactPhone")} />
                  </Field>
                </>
              )}
            </div>
            <MatchNote
              matches={matches}
              ready={(!!a.first && !!a.last) || goodPhone(answers.contactPhone)}
            />
          </Part>

          <Part title="What they need">
            <Named label="Therapy">
              <Pills
                label="Therapy"
                options={[
                  ...DISCIPLINES.map((d) => ({ id: d as string, label: SERVICE_NAME[d] })),
                  { id: NOT_SURE, label: "Not sure" },
                ]}
                value={unsure.therapy ? [NOT_SURE] : services}
                onChange={(v) => {
                  setUnsure((u) => ({ ...u, therapy: v === NOT_SURE && !u.therapy }));
                  set(
                    "services",
                    v === NOT_SURE
                      ? ""
                      : DISCIPLINES.filter((d) =>
                          d === v ? !services.includes(d) : services.includes(d),
                        ).join(", "),
                  );
                }}
              />
            </Named>
            <Named label="Funding">
              <Pills
                label="Funding"
                options={[...pills(PROGRAMS), { id: NOT_SURE, label: "Don't know yet" }]}
                value={unsure.funding ? NOT_SURE : a.program}
                onChange={(v) => {
                  setUnsure((u) => ({ ...u, funding: v === NOT_SURE }));
                  set("program", v === NOT_SURE ? "" : v);
                }}
              />
            </Named>
            {isProgram(a.program) && FUNDING_LABEL[a.program] && (
              <Field label={FUNDING_LABEL[a.program] ?? ""}>
                <input {...bind("fundingRef")} />
              </Field>
            )}
            <Named label="How soon">
              <Pills
                label="How soon"
                options={pills(URGENCIES)}
                value={a.urgency}
                onChange={(v) => set("urgency", v)}
              />
            </Named>
          </Part>

          <Part title="Notes">
            <div>
              <textarea
                aria-label="Notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What the caller told you, in their words"
                className={cn(inputClass, "h-auto py-2.5")}
              />
            </div>
            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-card border p-4 text-small",
                consent ? "border-accent-fill bg-accent-tint" : "border-border-strong",
              )}
            >
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 size-4 accent-accent-fill"
              />
              <span>
                <span className="block font-semibold text-ink-900">
                  The patient, or the person who decides for them, agrees to be referred
                </span>
                <span className="text-ink-700">
                  Written consent follows by text and is signed before the first visit.
                </span>
              </span>
            </label>
          </Part>
        </div>

        <aside className="space-y-4">
          <section className="rounded-card border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-section font-semibold text-ink-900">Ask the caller</h3>
              <span className="text-small font-semibold text-ink-500">
                {done} of {asks.length}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Questions answered"
              aria-valuenow={done}
              aria-valuemax={asks.length}
              className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-sunken"
            >
              <span
                className="block h-full rounded-full bg-accent-fill transition-all duration-(--duration-fast)"
                style={{ width: `${(done / asks.length) * 100}%` }}
              />
            </div>
            <ul className="mt-3 space-y-2 text-small">
              {asks.map((x) => (
                <li key={x.label} className="flex gap-2.5">
                  {x.done ? (
                    <CircleCheck
                      className="size-5 flex-none fill-healthy text-surface"
                      aria-label="Done"
                    />
                  ) : (
                    <Circle className="size-5 flex-none text-ink-400" aria-label="To ask" />
                  )}
                  <span className={x.done ? "text-ink-500" : "font-semibold text-ink-900"}>
                    {x.label}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-card bg-available-bg p-4 text-small">
            <h3 className="font-semibold text-available">Worked out for you</h3>
            <ul className="mt-2 space-y-2 text-ink-900">
              <Line icon={MapPin}>
                {a.suburb.trim()
                  ? regionLabel(regionOfSuburb(a.suburb))
                  : "Region shows once you add a suburb"}
              </Line>
              <Line icon={WalletCards}>
                {isProgram(a.program)
                  ? FUNDING_RULE[a.program]
                  : unsure.funding
                    ? "We find out the funding with them after the call."
                    : "Funding rules show once you choose a funding type"}
              </Line>
            </ul>
          </section>
          <section className="rounded-card bg-sunken p-4 text-small">
            <h3 className="font-semibold text-ink-900">What the caller gets afterwards</h3>
            <ul className="mt-2 space-y-2 text-ink-700">
              <Line icon={Mail}>
                {a.referrerEmail
                  ? `An email to ${a.referrerEmail} with the reference number`
                  : "An email with the reference number, if you add their email"}
              </Line>
              <Line icon={MessageSquare}>
                A text with the reference number, once a text service is connected
              </Line>
              <Line icon={FileSignature}>The consent form to sign</Line>
            </ul>
          </section>
        </aside>
      </div>
    </Sheet>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="text-section font-semibold text-ink-900">{title}</h3>
      {children}
    </section>
  );
}
function Named({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-caption font-semibold text-ink-700">{label}</p>
      {children}
    </div>
  );
}
function Line({ icon: Icon, children }: { icon: typeof Mail; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <Icon className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}
