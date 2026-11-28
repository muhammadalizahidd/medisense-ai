/*
 * The drawn parts of the sign-in screen. All decorative apart from the photo, coloured through the
 * [data-signin] tokens, and drawn in the units of the 1600 × 900 design.
 */

/** The two-leaf mark with the wordmark. */
export function SignInLogo({ className }: { className?: string }) {
  return (
    <div className={className}>
      <svg viewBox="0 0 66 56" aria-hidden="true">
        <defs>
          <linearGradient id="login-leaf" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--login-teal)" />
            <stop offset="1" stopColor="var(--login-mint)" />
          </linearGradient>
        </defs>
        <path d="M1 10c18 1 36 14 36 33 0 5-2 9-4 12C14 55 1 40 1 10Z" fill="var(--login-green)" />
        <path
          d="M65 1C40 3 21 19 21 38c0 7 4 14 12 17 20-2 33-22 32-54Z"
          fill="url(#login-leaf)"
          opacity="0.88"
        />
      </svg>
      <p>
        <span>Medisense</span>
        <span>Australia</span>
      </p>
    </div>
  );
}

/** Very soft shapes behind the middle of the page. */
export function SignInBackdrop({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 2800 900" aria-hidden="true" className={className}>
      <path
        d="M560 330C640 250 660 120 790 75S1010 70 1070 0H2800V900H900Z"
        fill="var(--login-mint-pale)"
        opacity="0.38"
      />
      <path
        d="M700 250C790 150 860 190 940 110S1090 40 1180 0H2800V900H940Z"
        fill="var(--login-mint-pale)"
        opacity="0.26"
      />
    </svg>
  );
}

/** The photo of a therapist and a young patient, in its curved shape. */
export function SignInPhoto({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 466 566"
      role="img"
      aria-label="A therapist laughing with a young patient in a wheelchair"
      className={className}
    >
      <defs>
        <clipPath id="login-photo">
          <path d="M466 0H300C268 6 244 16 220 30 175 58 130 94 94 134 62 172 37 220 18 260 6 292 1 320 1 346 2 376 5 400 12 416 18 428 22 434 30 444 45 466 68 486 100 502 130 518 150 528 184 541 220 553 250 561 285 561H318C345 556 360 548 385 537 415 522 440 513 466 506Z" />
        </clipPath>
      </defs>
      <image
        href="/images/login-care.jpg"
        x="-22"
        width="523"
        height="583"
        clipPath="url(#login-photo)"
        preserveAspectRatio="none"
      />
    </svg>
  );
}

/** The pale wave behind the photo. Runs past the design's left and bottom edges to fill a screen. */
export function SignInBackWave({ className }: { className?: string }) {
  return (
    <svg viewBox="-600 600 1800 800" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="login-back" gradientUnits="userSpaceOnUse" x1="0" x2="1000">
          <stop offset="0" stopColor="var(--login-mint-pale)" />
          <stop offset="0.5" stopColor="var(--login-mint)" />
          <stop offset="1" stopColor="var(--login-mint-pale)" />
        </linearGradient>
      </defs>
      <path
        d="M-600 760C-420 700-180 760 0 704 40 692 100 690 170 706 240 724 290 750 345 760 405 745 440 713 520 710 640 706 700 760 800 770 880 778 930 745 1000 735C1070 727 1110 830 1170 960V1400H-600Z"
        fill="url(#login-back)"
      />
    </svg>
  );
}

/** The deep teal wave along the bottom, over the photo's foot. */
export function SignInFrontWave({ className }: { className?: string }) {
  return (
    <svg viewBox="-600 600 1600 800" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="login-front" gradientUnits="userSpaceOnUse" x1="0" x2="900">
          <stop offset="0" stopColor="var(--login-teal-deep)" />
          <stop offset="1" stopColor="var(--login-teal)" />
        </linearGradient>
      </defs>
      <path
        d="M-600 840C-420 770-170 850 0 776 50 757 100 751 150 751 230 752 300 764 350 773 440 792 480 808 550 822 640 840 700 878 790 906L850 960V1400H-600Z"
        fill="url(#login-front)"
      />
    </svg>
  );
}

export function SignInPlus({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 104 104" aria-hidden="true" className={className}>
      <path
        d="M36 12a10 10 0 0 1 10-10h12a10 10 0 0 1 10 10v24h24a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10H68v24a10 10 0 0 1-10 10H46a10 10 0 0 1-10-10V68H12A10 10 0 0 1 2 58V46a10 10 0 0 1 10-10h24Z"
        fill="none"
        stroke="var(--login-mint)"
        strokeWidth="2.5"
      />
    </svg>
  );
}

export function SignInMap({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 90" aria-hidden="true" className={className}>
      <path
        d="M3 38c1-7 7-10 12-12 5-2 10-3 13-8l3-5 5 2 3-5 6 2 5-4 7 2-1 6 8 6 3-1 3-17 4 3 2 9 5 4 3 8 8 9c3 5 3 11 1 17l-6 12c-3 5-7 8-12 7l-6 2-8-4-3-6-4 1-3-8c-6-5-15-4-22-1l-7 4c-4 1-9 3-13 0l1-6-5-10ZM72 77l8 1-2 8-4 1Z"
        fill="none"
        stroke="var(--color-on-accent)"
        strokeOpacity="0.5"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The green shape in the card's top right corner. */
export function SignInCorner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 170" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="login-corner" x1="1" y1="0" x2="0.25" y2="0.75">
          <stop offset="0.25" stopColor="var(--login-green-light)" />
          <stop offset="1" stopColor="var(--login-mint-pale)" />
        </linearGradient>
      </defs>
      <path
        d="M0 0H200V170C186 140 168 105 140 82 116 62 80 60 55 46 35 34 22 12 0 0Z"
        fill="url(#login-corner)"
      />
    </svg>
  );
}
