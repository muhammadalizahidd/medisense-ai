import { AiRouteGuard } from "@/components/ai/ai-route-guard";
import { AiSwitchSync } from "@/components/ai/ai-switch-sync";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import {
  ChromeDemoStore,
  ChromePageGuide,
  ChromeSectionTabs,
  ChromeSidebar,
  ChromeTabBar,
  ChromeTopBar,
} from "@/components/shell/chrome";
import { PresenterLauncher } from "@/components/shell/presenter-launcher";
import { Toaster } from "@/components/ui/toast";
import { NumberFieldGuard } from "@/components/ui/number-field-guard";
import { SignOutConfirmHost } from "@/components/shell/sign-out-confirm";
import { DashboardLoading } from "@/components/ui/page";
import { NamePhotos } from "@/components/ui/name-photos";
import { NoteAssistEverywhere } from "@/components/ai/note-assist-everywhere";
import { AppearanceSync } from "@/features/appearance/appearance-sync";
import { fontVariables } from "./fonts";
import { ThemeScript } from "./theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Medisense · Clinical Operations & Supervision",
  description:
    "Medisense Clinical Operations & Supervision Intelligence Platform: an AI-assisted operational layer for allied health teams.",
};

/**
 * Dates follow today (see `lib/clock`), so page content renders per request instead of being
 * frozen at build time; the browser computes the same day, so hydration matches. Only the page
 * waits here: the sidebar and top bar are prerendered and show immediately.
 */
async function Today({ children }: { children: ReactNode }) {
  await connection();
  return children;
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en-AU"
      data-theme="clinical-ink"
      data-scheme="light"
      data-accent="paired"
      data-type="clinical"
      data-density="comfortable"
      data-text="default"
      data-nav="top"
      suppressHydrationWarning
      className={fontVariables}
    >
      <head>
        <ThemeScript />
      </head>
      <body suppressHydrationWarning>
        <Suspense fallback={null}>
          <ChromeDemoStore />
        </Suspense>
        <Suspense fallback={null}>
          <AiSwitchSync />
        </Suspense>
        <Toaster />
        <NumberFieldGuard />
        <SignOutConfirmHost />
        <AppearanceSync />
        <NoteAssistEverywhere />
        <NamePhotos />
        <div className="flex min-h-screen bg-page">
          <div data-chrome data-side-only className="contents">
            <Suspense
              fallback={
                <div className="xl:w-sidebar hidden h-screen w-16 flex-none border-r border-sidebar-border bg-sidebar md:block" />
              }
            >
              <ChromeSidebar />
            </Suspense>
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div data-chrome className="contents">
              <Suspense
                fallback={<div className="min-h-(--topbar-h) border-b border-border bg-topbar" />}
              >
                <ChromeTopBar />
              </Suspense>
              <Suspense fallback={null}>
                <ChromeSectionTabs />
              </Suspense>
            </div>
            <div className="min-w-0 flex-1">
              <Suspense fallback={<DashboardLoading />}>
                <Today>
                  <AiRouteGuard>{children}</AiRouteGuard>
                </Today>
              </Suspense>
            </div>
            <div data-chrome className="contents">
              <Suspense
                fallback={
                  <div className="sticky bottom-0 h-16 flex-none border-t border-sidebar-border bg-sidebar md:hidden" />
                }
              >
                <ChromeTabBar />
              </Suspense>
            </div>
          </div>
        </div>
        <div data-chrome className="contents">
          <Suspense fallback={null}>
            <ChromePageGuide />
          </Suspense>
          <PresenterLauncher />
        </div>
      </body>
    </html>
  );
}
