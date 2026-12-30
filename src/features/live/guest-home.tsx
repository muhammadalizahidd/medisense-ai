"use client";

import { ArrowRight, Check, HeartHandshake, Phone, Send, Video } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { callbackSchema, callbackTimes, callbackTopics, joinCode } from "@/lib/live/callback";
import { api, ApiError } from "@/lib/live/client";
import type { LucideIcon } from "lucide-react";
import { Choice, TextField } from "./form-bits";

const linkButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-body font-semibold hover:no-underline";

function Panel({
  icon: Icon,
  title,
  line,
  children,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 flex-none place-items-center rounded-control bg-accent-tint text-accent">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-section font-semibold text-ink-900">{title}</h2>
          <p className="text-small text-ink-700">{line}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function GuestHome() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <Panel
          icon={Send}
          title="Refer someone"
          line="For support coordinators, GPs, families and friends. We contact the person and take it from there."
        >
          <Link href="/refer" className={`${linkButton} bg-accent-fill text-on-accent`}>
            Make a referral <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Panel>
        <JoinVisit />
        <Panel
          icon={HeartHandshake}
          title="Want therapy for yourself or your family?"
          line="Create an account, then request therapy and see visits, plans and messages in one place."
        >
          <div className="flex flex-wrap gap-2">
            <Link
              href="/register"
              className={`${linkButton} border border-border-strong text-ink-900`}
            >
              Create an account
            </Link>
            <Link href="/login" className={`${linkButton} text-accent`}>
              Sign in
            </Link>
          </div>
        </Panel>
      </div>
      <CallMe />
      <p className="text-small text-ink-700 lg:col-span-2">
        In an emergency call <a href="tel:000">000</a>. For anything else phone{" "}
        <a href="tel:0730004100">07 3000 4100</a>, Monday to Friday, 9:00 am to 5:00 pm.
      </p>
    </div>
  );
}

function JoinVisit() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  return (
    <Panel
      icon={Video}
      title="Join a video visit"
      line="Open the link we sent you, or paste it here."
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const code = joinCode(text);
          if (code) router.push(`/join/${code}`);
          else setError("That doesn't look like a video visit link. Check the message we sent.");
        }}
      >
        <TextField
          label="Video visit link"
          required
          value={text}
          error={error || undefined}
          onChange={(v) => {
            setText(v);
            setError("");
          }}
        />
        <Button type="submit" className="self-start max-md:h-11" disabled={!text.trim()}>
          Open the visit
        </Button>
      </form>
    </Panel>
  );
}

function CallMe() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState<(typeof callbackTopics)[number]>("Starting therapy");
  const [time, setTime] = useState<(typeof callbackTimes)[number]>("Any time");
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (sent)
    return (
      <section
        role="status"
        className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-5"
      >
        <span className="grid size-10 place-items-center rounded-full bg-healthy-bg text-healthy">
          <Check className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-section font-semibold text-ink-900">We&apos;ll call you</h2>
        <p className="text-body text-ink-700">
          Our team phones {phone} by the end of the next business day.
        </p>
        <Button onClick={() => setSent(false)}>Send another</Button>
      </section>
    );

  return (
    <Panel
      icon={Phone}
      title="Ask us to call you"
      line="Leave your number and our admin team phones you."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const input = { name, phone, topic, time, website };
          const checked = callbackSchema.safeParse(input);
          if (!checked.success) {
            const of = (field: string) =>
              checked.error.issues.find((i) => i.path[0] === field)?.message;
            setErrors({ name: of("name"), phone: of("phone") });
            return;
          }
          setErrors({});
          setFailed("");
          setBusy(true);
          try {
            await api("/api/callback", { body: input });
            setSent(true);
          } catch (err) {
            setFailed(
              err instanceof ApiError ? err.message : "That didn't send. Try again, or phone us.",
            );
          }
          setBusy(false);
        }}
      >
        <TextField label="Your name" required value={name} onChange={setName} error={errors.name} />
        <TextField
          label="Phone number"
          type="tel"
          required
          value={phone}
          onChange={setPhone}
          error={errors.phone}
        />
        <Choice
          label="What is it about?"
          options={callbackTopics}
          value={topic}
          onChange={setTopic}
        />
        <Choice label="Best time" options={callbackTimes} value={time} onChange={setTime} />
        {/* People never see this; a filled one comes from an automatic form filler. */}
        <div className="sr-only" aria-hidden="true">
          <input
            tabIndex={-1}
            autoComplete="off"
            name="website"
            aria-label="Leave this empty"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>
        {failed && (
          <p role="alert" className="text-small text-over">
            {failed}
          </p>
        )}
        <Button type="submit" variant="primary" className="max-md:h-11" loading={busy}>
          Ask for a call
        </Button>
      </form>
    </Panel>
  );
}
