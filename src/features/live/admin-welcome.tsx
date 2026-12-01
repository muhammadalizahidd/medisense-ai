"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppCard, BrandMark } from "@/features/mobile/ui";
import { cn } from "@/lib/cn";
import { SignInForm } from "./sign-in-form";

/*
 * The Admin app's signed-out screen, after the Patient app's welcome: the brand, three slides, then
 * the sign-in form in a card and the quiet quick sign-in link. Nothing between that link and the
 * device is positioned in a way that traps its sheet, so the sheet still covers the whole screen.
 */

const art = "h-36 w-full @3xl:h-56";

function BlobA() {
  return (
    <path
      d="M18 200c-14-62 28-128 108-136 46-5 64 20 112 14 56-7 92 36 86 92-4 38-30 64-70 70H70c-30-4-46-18-52-40Z"
      fill="var(--color-art-blob)"
    />
  );
}

function BlobB() {
  return (
    <path
      d="M24 196c-12-66 40-130 120-134 50-3 70 24 116 18 50-6 80 34 72 86-6 36-32 58-68 62H76c-30-4-46-14-52-32Z"
      fill="var(--color-art-blob)"
    />
  );
}

function Ground() {
  return <path d="M40 214c38-20 96-18 140-10s100 8 132-6v14H40Z" fill="var(--color-art-blob-2)" />;
}

function LeavesL() {
  return (
    <>
      <path d="M44 214c-4-30 4-58 22-70-2 26-8 48-16 70Z" fill="var(--color-art-leaf)" />
      <path d="M52 214c6-26 24-44 44-46-12 18-24 34-36 46Z" fill="var(--color-art-leaf-2)" />
      <path d="M40 214c-14-18-20-38-14-56 10 16 14 34 18 56Z" fill="var(--color-art-leaf-2)" />
    </>
  );
}

function LeavesR() {
  return (
    <>
      <path d="M300 214c6-34-2-62-20-76 0 28 6 52 14 76Z" fill="var(--color-art-leaf)" />
      <path d="M306 214c14-18 22-38 18-56-10 16-16 34-22 56Z" fill="var(--color-art-leaf-2)" />
    </>
  );
}

/** A live board with a capacity ring, bars and a sunrise badge. */
function ArtDay() {
  return (
    <svg viewBox="0 0 340 250" aria-hidden="true" className={art}>
      <BlobA />
      <Ground />
      <rect x="80" y="52" width="180" height="150" rx="18" fill="var(--color-surface)" />
      <rect x="80" y="52" width="180" height="34" rx="18" fill="var(--color-accent-fill)" />
      <rect x="80" y="70" width="180" height="16" fill="var(--color-accent-fill)" />
      {[100, 114, 128].map((cx) => (
        <circle key={cx} cx={cx} cy="69" r="4" fill="var(--color-surface)" opacity=".6" />
      ))}
      <circle cx="128" cy="136" r="28" fill="none" stroke="var(--color-sunken)" strokeWidth="10" />
      <circle
        cx="128"
        cy="136"
        r="28"
        fill="none"
        stroke="var(--color-accent-fill)"
        strokeWidth="10"
        strokeDasharray="132 176"
        strokeLinecap="round"
        transform="rotate(-90 128 136)"
      />
      <circle cx="128" cy="136" r="6" fill="var(--color-app-3)" />
      <rect x="180" y="146" width="14" height="30" rx="5" fill="var(--color-app-2-tint)" />
      <rect x="200" y="126" width="14" height="50" rx="5" fill="var(--color-app-2)" />
      <rect x="220" y="112" width="14" height="64" rx="5" fill="var(--color-accent-fill)" />
      <rect x="100" y="184" width="140" height="8" rx="4" fill="var(--color-sunken)" />
      <circle cx="262" cy="60" r="26" fill="var(--color-surface)" />
      <circle cx="262" cy="60" r="20" fill="var(--color-app-3-tint)" />
      <path d="M250 66a12 12 0 0 1 24 0Z" fill="var(--color-app-3)" />
      <path
        d="M246 70h32M262 42v6M247 49l4 4M277 49l-4 4"
        stroke="var(--color-app-3-ink)"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <LeavesL />
      <LeavesR />
    </svg>
  );
}

/** A phone call becoming a booked slot. */
function ArtBooking() {
  return (
    <svg viewBox="0 0 340 250" aria-hidden="true" className={art}>
      <BlobB />
      <Ground />
      <rect x="132" y="64" width="138" height="138" rx="18" fill="var(--color-surface)" />
      <rect x="132" y="64" width="138" height="36" rx="18" fill="var(--color-accent-fill)" />
      <rect x="132" y="84" width="138" height="16" fill="var(--color-accent-fill)" />
      <rect x="156" y="52" width="10" height="24" rx="5" fill="var(--color-ink-700)" />
      <rect x="236" y="52" width="10" height="24" rx="5" fill="var(--color-ink-700)" />
      <g fill="var(--color-sunken)">
        <rect x="150" y="112" width="28" height="22" rx="6" />
        <rect x="188" y="112" width="28" height="22" rx="6" />
        <rect x="150" y="144" width="28" height="22" rx="6" />
        <rect x="226" y="144" width="28" height="22" rx="6" />
        <rect x="150" y="176" width="28" height="18" rx="6" />
        <rect x="188" y="176" width="28" height="18" rx="6" />
      </g>
      <rect x="226" y="112" width="28" height="22" rx="6" fill="var(--color-app-2)" />
      <rect x="188" y="144" width="28" height="22" rx="6" fill="var(--color-accent-fill)" />
      <path
        d="M202 149v12M196 155h12"
        stroke="var(--color-surface)"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="40" y="72" width="84" height="64" rx="20" fill="var(--color-app-2-tint)" />
      <path d="M64 132l-6 20 22-16Z" fill="var(--color-app-2-tint)" />
      <path
        d="M70 90c0 16 12 30 28 32l7-9-9-7-6 4c-7-3-11-8-13-14l5-6-7-9Z"
        fill="var(--color-app-2-ink)"
      />
      <rect x="36" y="156" width="92" height="42" rx="12" fill="var(--color-surface)" />
      <circle cx="57" cy="177" r="10" fill="var(--color-art-skin)" />
      <path d="M47 175c0-8 5-12 10-12s10 4 10 12c-4-4-16-4-20 0Z" fill="var(--color-art-hair)" />
      <rect
        x="74"
        y="168"
        width="42"
        height="7"
        rx="3.5"
        fill="var(--color-ink-700)"
        opacity=".7"
      />
      <rect x="74" y="181" width="30" height="7" rx="3.5" fill="var(--color-sunken)" />
      <path
        d="M124 104c30 0 40 20 64 40"
        stroke="var(--color-app-3)"
        strokeWidth="3"
        strokeDasharray="2 7"
        strokeLinecap="round"
        fill="none"
      />
      <LeavesR />
    </svg>
  );
}

/** A checklist with ticks, one pending box, a signature and a seal. */
function ArtApprovals() {
  const tick = {
    stroke: "var(--color-surface)",
    fill: "none",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <svg viewBox="0 0 340 250" aria-hidden="true" className={art}>
      <BlobA />
      <Ground />
      <rect
        x="112"
        y="58"
        width="132"
        height="150"
        rx="16"
        fill="var(--color-app-2-tint)"
        transform="rotate(-6 178 133)"
      />
      <rect x="104" y="52" width="132" height="154" rx="16" fill="var(--color-surface)" />
      <rect x="122" y="70" width="70" height="10" rx="5" fill="var(--color-ink-700)" />
      {[96, 124, 152].map((y, i) => (
        <g key={y}>
          {i < 2 ? (
            <>
              <rect x="122" y={y} width="20" height="20" rx="6" fill="var(--color-accent-fill)" />
              <path d={`M126 ${y + 10}l5 5 8-9`} strokeWidth="3" {...tick} />
            </>
          ) : (
            <rect
              x="122"
              y={y}
              width="20"
              height="20"
              rx="6"
              fill="var(--color-app-3-tint)"
              stroke="var(--color-app-3)"
              strokeWidth="2"
            />
          )}
          <rect x="150" y={y + 6} width="66" height="8" rx="4" fill="var(--color-sunken)" />
        </g>
      ))}
      <path
        d="M124 186c8-10 14-10 16 0s10 6 16-4 10-6 14 2 8 4 16-4"
        stroke="var(--color-ink-700)"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="122" y="194" width="96" height="2" rx="1" fill="var(--color-sunken)" />
      <circle
        cx="238"
        cy="64"
        r="30"
        fill="none"
        stroke="var(--color-app-2-tint)"
        strokeWidth="5"
      />
      <circle cx="238" cy="64" r="24" fill="var(--color-app-2)" />
      <path d="M228 64l7 7 13-14" strokeWidth="4" {...tick} />
      <LeavesL />
      <LeavesR />
    </svg>
  );
}

const slides = [
  {
    title: ["Run the whole day", "from one place"],
    text: "Today's briefing, every clinician's visits and your tasks, live.",
    art: <ArtDay />,
  },
  {
    title: ["Book a caller", "in seconds"],
    text: "A name and phone are enough. Real free times for every clinician.",
    art: <ArtBooking />,
  },
  {
    title: ["Approvals stay", "in your hands"],
    text: "Proposals wait for you. Nothing changes until a person confirms.",
    art: <ArtApprovals />,
  },
];

export function AdminWelcome({
  wrongRole,
  onSignedIn,
  quick,
}: {
  /** Someone is signed in, but not as an admin: "a patient" or "a therapist". */
  wrongRole: string | null;
  onSignedIn: () => void;
  /** The one-tap demo sign-in, shown as a quiet link. */
  quick: ReactNode;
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
    <div className="relative -mt-2 min-h-full overflow-hidden pb-8 @3xl:mx-auto @3xl:grid @3xl:max-w-4xl @3xl:grid-cols-2 @3xl:items-center @3xl:gap-x-10 @3xl:pt-16">
      {/* On a tablet the content box would cut the corner blob square, so it is left out. */}
      <svg
        viewBox="0 0 410 260"
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-0 w-75 fill-(--color-art-blob) @3xl:hidden"
      >
        <path d="M410 0v220c-60 10-110-20-130-70S220 40 260 0Z" />
      </svg>
      <div className="relative flex items-center justify-center gap-3 pt-4 @3xl:col-span-2">
        <BrandMark className="h-11 w-12" />
        <div>
          <p className="text-app-hero leading-none font-extrabold tracking-tight text-ink-900">
            Medisense
          </p>
          <p className="mt-1 text-caption font-bold tracking-[0.32em] text-ink-500">
            PRACTICE ADMIN
          </p>
        </div>
      </div>
      {wrongRole && (
        <p className="relative mx-4 mt-4 rounded-card bg-watch-bg px-4 py-3 text-body text-watch @3xl:col-span-2">
          You&apos;re signed in as {wrongRole}. Sign in with an admin account to use this app.
        </p>
      )}
      <div className="min-w-0">
        <div
          className="relative mt-5 overflow-hidden"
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
      </div>
      <div className="min-w-0">
        <AppCard className="relative mx-4 p-5 @3xl:mx-0">
          <h2 className="mb-4 type-app-title text-ink-900">Admin sign-in</h2>
          <SignInForm staffOnly onSignedIn={onSignedIn} />
        </AppCard>
        <div data-quick-link className="relative mt-3 flex justify-center">
          {quick}
        </div>
      </div>
    </div>
  );
}
