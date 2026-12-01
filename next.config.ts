import type { NextConfig } from "next";

const sectionHomes = [
  ["/caseloads", "/caseloads/sarah-thompson"],
  ["/supervision", "/supervision/sarah-thompson"],
  ["/case-notes", "/case-notes/mia-robinson"],
  ["/progress-reports", "/progress-reports/emily-carter"],
] as const;

/** The design mock-ups were replaced by the real screens, so their old links lead there. */
const previewHomes = [
  ["/design-preview", "/"],
  ["/design-preview/overview", "/"],
  ["/design-preview/presenter", "/"],
  ["/design-preview/my-day", "/my-day"],
  ["/design-preview/phone", "/my-day"],
  ["/design-preview/note", "/sessions/oliver-grant"],
  ["/design-preview/prepared", "/sessions/oliver-grant/prepared"],
  ["/design-preview/admin-queue", "/admin-queue"],
  ["/design-preview/time-skip", "/since-yesterday"],
  ["/design-preview/supervision", "/supervision/sarah-thompson"],
  ["/design-preview/roadmap", "/roadmap"],
  ["/future-hospital", "/hospital"],
  ["/future-finance", "/billing"],
] as const;

/** "Client" became "patient" across the product on 10 Nov 2026; old links still work. */
const renamed = [
  ["/clients", "/patients"],
  ["/clients/:id", "/patients/:id"],
  ["/clients-requiring-attention", "/patients-requiring-attention"],
  ["/mobile/client", "/mobile/patient"],
] as const;

const nextConfig: NextConfig = {
  // A production build can go to its own folder (NEXT_DIST_DIR) so it never touches the dev cache.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  devIndicators: false,
  partialPrefetching: true,
  // The PDF library renders on the server only, and the document font files are read from disk,
  // so they must travel with the routes that make PDFs.
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: {
    "/api/care/reports/exports/**": ["./src/assets/fonts/**"],
    "/api/care/**": ["./src/assets/fonts/**"],
  },
  experimental: {
    // Only the icons a screen uses end up in its bundle.
    optimizePackageImports: ["@phosphor-icons/react"],
    // The persistent dev cache went stale twice and put the browser in a reload loop
    // (every HMR connection reported the client entry as changed). Dev builds start clean.
    turbopackFileSystemCacheForDev: false,
    // The build cache restored on Vercel kept an old globals.css: the deployment shipped new
    // pages with the previous stylesheet. Production builds start clean too.
    turbopackFileSystemCacheForBuild: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      ...[...sectionHomes, ...previewHomes].map(([source, destination]) => ({
        source,
        destination,
        permanent: false,
      })),
      ...renamed.map(([source, destination]) => ({ source, destination, permanent: true })),
    ];
  },
};

export default nextConfig;
