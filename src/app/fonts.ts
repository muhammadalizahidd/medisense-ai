// Medisense typefaces. Each font exposes a CSS variable that globals.css reads through
// data-type="…". Only the default set (Clinical: Inter) is preloaded; the others download on demand
// when someone picks them in Appearance.
//
// The files live in src/assets/fonts/web (latin subset, from Google Fonts, all SIL Open Font
// Licence), so building never needs the internet. next/font needs every option written out in
// each call (no shared object or spread).
import localFont from "next/font/local";

export const instrumentSerif = localFont({
  src: [
    {
      path: "../assets/fonts/web/instrument-serif-400-italic.woff2",
      weight: "400",
      style: "italic",
    },
    { path: "../assets/fonts/web/instrument-serif-400.woff2", weight: "400", style: "normal" },
  ],
  variable: "--ff-instrument-serif",
  display: "swap",
  preload: false,
});

export const instrumentSans = localFont({
  src: [
    {
      path: "../assets/fonts/web/instrument-sans-400-700.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
  variable: "--ff-instrument-sans",
  display: "swap",
  preload: false,
});

export const jetbrainsMono = localFont({
  src: [
    {
      path: "../assets/fonts/web/jetbrains-mono-400-500.woff2",
      weight: "400 500",
      style: "normal",
    },
  ],
  variable: "--ff-jetbrains-mono",
  display: "swap",
});

export const newsreader = localFont({
  src: [
    { path: "../assets/fonts/web/newsreader-200-800.woff2", weight: "200 800", style: "normal" },
  ],
  variable: "--ff-newsreader",
  display: "swap",
  preload: false,
});

export const sourceSans = localFont({
  src: [
    { path: "../assets/fonts/web/source-sans-3-200-900.woff2", weight: "200 900", style: "normal" },
  ],
  variable: "--ff-source-sans",
  display: "swap",
  preload: false,
});

export const sourceCode = localFont({
  src: [
    {
      path: "../assets/fonts/web/source-code-pro-400-500.woff2",
      weight: "400 500",
      style: "normal",
    },
  ],
  variable: "--ff-source-code",
  display: "swap",
  preload: false,
});

export const fraunces = localFont({
  src: [{ path: "../assets/fonts/web/fraunces-100-900.woff2", weight: "100 900", style: "normal" }],
  variable: "--ff-fraunces",
  display: "swap",
  preload: false,
});

/** The sign-in screen's own face, in every theme. */
export const jakarta = localFont({
  src: [
    {
      path: "../assets/fonts/web/plus-jakarta-sans-200-800.woff2",
      weight: "200 800",
      style: "normal",
    },
  ],
  variable: "--ff-jakarta",
  display: "swap",
  preload: false,
});

export const inter = localFont({
  src: [{ path: "../assets/fonts/web/inter-100-900.woff2", weight: "100 900", style: "normal" }],
  variable: "--ff-inter",
  display: "swap",
});

export const sourceSerif = localFont({
  src: [
    {
      path: "../assets/fonts/web/source-serif-4-200-900.woff2",
      weight: "200 900",
      style: "normal",
    },
  ],
  variable: "--ff-source-serif",
  display: "swap",
  preload: false,
});

export const plexSans = localFont({
  src: [
    { path: "../assets/fonts/web/ibm-plex-sans-400-700.woff2", weight: "400 700", style: "normal" },
  ],
  variable: "--ff-plex-sans",
  display: "swap",
  preload: false,
});

export const plexMono = localFont({
  src: [
    { path: "../assets/fonts/web/ibm-plex-mono-400.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/web/ibm-plex-mono-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--ff-plex-mono",
  display: "swap",
  preload: false,
});

export const interTight = localFont({
  src: [
    { path: "../assets/fonts/web/inter-tight-500-600.woff2", weight: "500 600", style: "normal" },
  ],
  variable: "--ff-inter-tight",
  display: "swap",
  preload: false,
});

export const literata = localFont({
  src: [{ path: "../assets/fonts/web/literata-200-900.woff2", weight: "200 900", style: "normal" }],
  variable: "--ff-literata",
  display: "swap",
  preload: false,
});

export const atkinson = localFont({
  src: [
    { path: "../assets/fonts/web/atkinson-hyperlegible-400.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/web/atkinson-hyperlegible-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--ff-atkinson",
  display: "swap",
  preload: false,
});
/** Put this on <html className={fontVariables}>. */
export const fontVariables = [
  instrumentSerif,
  instrumentSans,
  jetbrainsMono,
  newsreader,
  sourceSans,
  sourceCode,
  fraunces,
  inter,
  sourceSerif,
  plexSans,
  plexMono,
  interTight,
  literata,
  atkinson,
  // The apps and the pages they open inside the phone use Plus Jakarta Sans.
  jakarta,
]
  .map((f) => f.variable)
  .join(" ");
