"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BrandMark } from "@/features/mobile/ui";

/*
 * The patient app's signed-out screen, from design-reference/mockup/patient-app.html: the logo,
 * three slides, and the two ways in. The buttons open the real sign-in form in a sheet; nothing
 * here signs anyone in by itself.
 */

/** A therapist and an older patient with a resistance band. Flat, theme-coloured. */
function ArtCare() {
  return (
    <svg viewBox="0 0 340 250" aria-hidden="true" className="h-49 w-full">
      <path
        d="M18 200c-14-62 28-128 108-136 46-5 64 20 112 14 56-7 92 36 86 92-4 38-30 64-70 70H70c-30-4-46-18-52-40Z"
        fill="var(--color-art-blob)"
      />
      <path d="M40 214c38-20 96-18 140-10s100 8 132-6v14H40Z" fill="var(--color-art-blob-2)" />
      <path d="M44 214c-4-30 4-58 22-70-2 26-8 48-16 70Z" fill="var(--color-art-leaf)" />
      <path d="M52 214c6-26 24-44 44-46-12 18-24 34-36 46Z" fill="var(--color-art-leaf-2)" />
      <path d="M40 214c-14-18-20-38-14-56 10 16 14 34 18 56Z" fill="var(--color-art-leaf-2)" />
      <path d="M300 214c6-34-2-62-20-76 0 28 6 52 14 76Z" fill="var(--color-art-leaf)" />
      <path d="M306 214c14-18 22-38 18-56-10 16-16 34-22 56Z" fill="var(--color-art-leaf-2)" />
      <rect
        x="80"
        y="170"
        width="70"
        height="12"
        rx="6"
        fill="var(--color-ink-700)"
        opacity=".15"
      />
      <path d="M96 214l6-46h40l6 46Z" fill="var(--color-accent-fill)" />
      <path d="M100 124c0-14 10-24 22-24s22 10 22 24l4 50h-52Z" fill="var(--color-surface)" />
      <path
        d="M100 124c0-14 10-24 22-24s22 10 22 24l4 50h-14l-4-40h-16l-4 40h-14Z"
        fill="var(--color-app-2-tint)"
      />
      <rect x="114" y="88" width="16" height="16" rx="6" fill="var(--color-art-skin)" />
      <circle cx="122" cy="74" r="20" fill="var(--color-art-skin)" />
      <path
        d="M100 76c-2-20 10-32 24-32 16 0 26 10 24 28-10-6-24-10-34-6-6 2-10 6-14 10Z"
        fill="var(--color-art-hair)"
      />
      <path d="M142 64c10 8 12 28 6 44-4-12-4-26-6-44Z" fill="var(--color-art-hair)" />
      <path d="M142 124c14 8 26 20 34 34l-8 6c-10-12-22-22-32-26Z" fill="var(--color-app-2-tint)" />
      <circle cx="174" cy="160" r="7" fill="var(--color-art-skin)" />
      <path d="M226 214l2-40h46l4 40Z" fill="var(--color-ink-700)" opacity=".85" />
      <path d="M216 176c0-26 12-52 36-52s36 26 34 52Z" fill="var(--color-accent-fill)" />
      <rect x="244" y="104" width="16" height="16" rx="6" fill="var(--color-art-skin-2)" />
      <circle cx="252" cy="90" r="20" fill="var(--color-art-skin-2)" />
      <path
        d="M232 90c-2-18 8-28 20-28 14 0 24 10 22 26-6-8-16-12-26-12-6 0-12 6-16 14Z"
        fill="var(--color-art-hair-2)"
      />
      <path d="M222 140c-12 6-22 14-30 24l8 6c8-8 18-14 28-18Z" fill="var(--color-accent-fill)" />
      <circle cx="194" cy="166" r="7" fill="var(--color-art-skin-2)" />
      <path
        d="M176 160c6 6 12 8 18 6"
        stroke="var(--color-app-3)"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M174 162c8 14 16 18 24 6"
        stroke="var(--color-app-3)"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="218" y="172" width="64" height="10" rx="5" fill="var(--color-ink-700)" />
      <rect x="276" y="128" width="10" height="54" rx="5" fill="var(--color-ink-700)" />
      <rect x="224" y="180" width="6" height="34" fill="var(--color-ink-700)" />
      <rect x="272" y="180" width="6" height="34" fill="var(--color-ink-700)" />
    </svg>
  );
}

/** A calendar with the next visit ticked, a house and a clock. */
function ArtVisits() {
  return (
    <svg viewBox="0 0 340 250" aria-hidden="true" className="h-49 w-full">
      <path
        d="M24 196c-12-66 40-130 120-134 50-3 70 24 116 18 50-6 80 34 72 86-6 36-32 58-68 62H76c-30-4-46-14-52-32Z"
        fill="var(--color-art-blob)"
      />
      <path d="M40 214c38-18 96-16 140-8s100 8 132-6v14H40Z" fill="var(--color-art-blob-2)" />
      <rect x="92" y="62" width="160" height="140" rx="18" fill="var(--color-surface)" />
      <rect x="92" y="62" width="160" height="38" rx="18" fill="var(--color-accent-fill)" />
      <rect x="92" y="84" width="160" height="16" fill="var(--color-accent-fill)" />
      <rect x="120" y="50" width="10" height="26" rx="5" fill="var(--color-ink-700)" />
      <rect x="214" y="50" width="10" height="26" rx="5" fill="var(--color-ink-700)" />
      <g fill="var(--color-sunken)">
        <rect x="110" y="114" width="26" height="22" rx="6" />
        <rect x="146" y="114" width="26" height="22" rx="6" />
        <rect x="218" y="114" width="26" height="22" rx="6" />
        <rect x="110" y="146" width="26" height="22" rx="6" />
        <rect x="182" y="146" width="26" height="22" rx="6" />
        <rect x="218" y="146" width="26" height="22" rx="6" />
        <rect x="110" y="176" width="26" height="16" rx="6" />
        <rect x="146" y="176" width="26" height="16" rx="6" />
      </g>
      <rect x="182" y="114" width="26" height="22" rx="6" fill="var(--color-app-2)" />
      <rect x="146" y="146" width="26" height="22" rx="6" fill="var(--color-accent-fill)" />
      <path
        d="M152 157l5 5 9-10"
        stroke="var(--color-surface)"
        strokeWidth="3.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="272" cy="70" r="28" fill="var(--color-surface)" />
      <circle cx="272" cy="70" r="22" fill="var(--color-app-3-tint)" />
      <path
        d="M272 56v15l10 6"
        stroke="var(--color-app-3-ink)"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M38 214v-40l28-24 28 24v40Z" fill="var(--color-app-2-tint)" />
      <path
        d="M30 178l36-32 36 32"
        stroke="var(--color-app-2-ink)"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="58" y="188" width="16" height="26" rx="3" fill="var(--color-app-2)" />
      <path d="M300 214c6-34-2-62-20-76 0 28 6 52 14 76Z" fill="var(--color-art-leaf)" />
      <path d="M306 214c14-18 22-38 18-56-10 16-16 34-22 56Z" fill="var(--color-art-leaf-2)" />
    </svg>
  );
}

/** Rising bars, a trend line and a goal flag. */
function ArtProgress() {
  return (
    <svg viewBox="0 0 340 250" aria-hidden="true" className="h-49 w-full">
      <path
        d="M18 200c-14-62 28-128 108-136 46-5 64 20 112 14 56-7 92 36 86 92-4 38-30 64-70 70H70c-30-4-46-18-52-40Z"
        fill="var(--color-art-blob)"
      />
      <path d="M40 214c38-20 96-18 140-10s100 8 132-6v14H40Z" fill="var(--color-art-blob-2)" />
      <rect x="70" y="150" width="34" height="64" rx="8" fill="var(--color-app-2-tint)" />
      <rect x="118" y="126" width="34" height="88" rx="8" fill="var(--color-app-2)" />
      <rect
        x="166"
        y="100"
        width="34"
        height="114"
        rx="8"
        fill="var(--color-accent-fill)"
        opacity=".75"
      />
      <rect x="214" y="72" width="34" height="142" rx="8" fill="var(--color-accent-fill)" />
      <path
        d="M76 132l48-26 48-20 50-34"
        stroke="var(--color-app-3)"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="76"
        cy="132"
        r="7"
        fill="var(--color-surface)"
        stroke="var(--color-app-3)"
        strokeWidth="4"
      />
      <circle
        cx="124"
        cy="106"
        r="7"
        fill="var(--color-surface)"
        stroke="var(--color-app-3)"
        strokeWidth="4"
      />
      <circle
        cx="172"
        cy="86"
        r="7"
        fill="var(--color-surface)"
        stroke="var(--color-app-3)"
        strokeWidth="4"
      />
      <rect x="228" y="22" width="5" height="54" rx="2.5" fill="var(--color-ink-700)" />
      <path d="M233 24h40l-10 13 10 13h-40Z" fill="var(--color-app-3)" />
      <path d="M44 214c-4-30 4-58 22-70-2 26-8 48-16 70Z" fill="var(--color-art-leaf)" />
      <path d="M52 214c6-26 24-44 44-46-12 18-24 34-36 46Z" fill="var(--color-art-leaf-2)" />
      <path d="M296 214c6-30-2-54-18-66 0 24 6 46 12 66Z" fill="var(--color-art-leaf)" />
    </svg>
  );
}

const slides = [
  {
    title: ["Therapy care", "made simple"],
    text: "See your visits, message your care team and follow your progress.",
    art: <ArtCare />,
  },
  {
    title: ["Your visits,", "always in view"],
    text: "Confirm, change or request visits, and know who is coming.",
    art: <ArtVisits />,
  },
  {
    title: ["See your", "progress grow"],
    text: "Read your plan, log home activities and check in weekly.",
    art: <ArtProgress />,
  },
];

export function PatientWelcome({
  staff,
  sent,
  quick,
  onSignIn,
  onEmailCode,
  onRegister,
  onRefer,
}: {
  /** Someone is signed in, but as staff. */
  staff: boolean;
  /** The card shown after a referral is sent from here. */
  sent?: ReactNode;
  /** The one-tap demo sign-in, shown as a quiet link. */
  quick: ReactNode;
  onSignIn: () => void;
  /** Sign in with a one-time code sent by email. */
  onEmailCode?: () => void;
  onRegister?: () => void;
  onRefer?: () => void;
}) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const startX = useRef<number | null>(null);

  // The slides move on by themselves until someone touches them; never under reduced motion.
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setSlide((s) => (s + 1) % slides.length), 6000);
    return () => clearInterval(timer);
  }, [paused]);

  const go = (n: number) => {
    setPaused(true);
    setSlide((n + slides.length) % slides.length);
  };

  return (
    <div className="relative -mt-2 min-h-full overflow-hidden pb-8">
      <svg
        viewBox="0 0 410 260"
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-0 w-75 fill-(--color-art-blob)"
      >
        <path d="M410 0v220c-60 10-110-20-130-70S220 40 260 0Z" />
      </svg>
      <div className="relative flex items-center justify-center gap-3 pt-4">
        <BrandMark className="h-11 w-12" />
        <div>
          <p className="text-app-hero leading-none font-extrabold tracking-tight text-ink-900">
            Medisense
          </p>
          <p className="mt-1 text-caption font-bold tracking-[0.32em] text-ink-500">THERAPY CARE</p>
        </div>
      </div>
      {staff && (
        <p className="relative mx-4 mt-4 rounded-card bg-watch-bg px-4 py-3 text-body text-watch">
          You&apos;re signed in as staff. Sign in with a patient account to use this app.
        </p>
      )}
      <div
        className="relative mt-6 overflow-hidden"
        aria-roledescription="carousel"
        aria-label="About the app"
        onPointerDown={(e) => {
          startX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (startX.current === null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > 40) go(slide + (dx < 0 ? 1 : -1));
        }}
        onFocus={() => setPaused(true)}
      >
        <div
          className="flex transition-transform duration-(--duration-sheet) ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${slide * 100}%)` }}
        >
          {slides.map((s, i) => (
            <div
              key={s.text}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}`}
              aria-hidden={i !== slide}
              className="w-full flex-none px-7.5"
            >
              <h2 className="text-app-page leading-tight font-extrabold tracking-tight text-ink-900">
                {s.title[0]}
                <br />
                {s.title[1]}
              </h2>
              <p className="mt-2.5 text-app-body text-ink-700">{s.text}</p>
              <div className="mt-1.5">{s.art}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="relative mt-1.5 mb-5 flex justify-center gap-2">
        {slides.map((s, i) => (
          <button
            key={s.text}
            type="button"
            aria-label={`Slide ${i + 1} of ${slides.length}`}
            aria-current={i === slide}
            onClick={() => go(i)}
            className={cn(
              "h-2 cursor-pointer rounded-full transition-all duration-(--duration-base)",
              i === slide ? "w-6 bg-accent-fill" : "w-2 bg-border-strong",
            )}
          />
        ))}
      </div>
      {sent && <div className="relative mx-4 mb-4">{sent}</div>}
      <div className="relative flex flex-col gap-3 px-7.5">
        <button
          type="button"
          onClick={onSignIn}
          className="flex h-13 cursor-pointer items-center justify-center rounded-full bg-accent-fill text-app-row font-bold text-on-accent hover:bg-accent-fill-hover active:scale-[0.98]"
        >
          Sign in
        </button>
        {/* Patients sign in with their email only: a password, or a code sent to it. */}
        {onEmailCode && (
          <button
            type="button"
            onClick={onEmailCode}
            data-app-outline
            className="flex h-13 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface text-app-row font-bold text-ink-900 active:scale-[0.98]"
          >
            Email me a sign-in code
          </button>
        )}
      </div>
      {onRegister && (
        <p className="relative mt-4.5 text-center text-app-body text-ink-700">
          New to Medisense?{" "}
          <button
            type="button"
            onClick={onRegister}
            className="cursor-pointer font-extrabold text-app-3-ink"
          >
            Create an account
          </button>
        </p>
      )}
      {onRefer && (
        <p className="relative mt-2.5 text-center text-app-body text-ink-700">
          Referring someone else?{" "}
          <button
            type="button"
            onClick={onRefer}
            className="cursor-pointer font-extrabold text-app-3-ink"
          >
            Make a referral
          </button>
        </p>
      )}
      <div data-quick-link className="relative mt-2 flex justify-center">
        {quick}
      </div>
    </div>
  );
}
