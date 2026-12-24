"use client";

import { confirmSignOut } from "@/components/shell/sign-out-confirm";
import { AppLargeTitle, AppPage, AppSection, Glyph } from "@/features/mobile/ui";
import { useLiveEvents } from "@/lib/live/client";
import type { SessionUser } from "@/lib/live/types";
import { MyRequests, RequestButtons, useCareRequests, type OpenRequest } from "./care-requests";
import { PatientSignInCard } from "./patient-panels";

/** The patient app for someone who isn't a patient yet: the same as the website's first home. */
export function AppStarter({
  user,
  onOpen,
  onAccepted,
  onSignedOut,
}: {
  user: SessionUser;
  onOpen: (ask: OpenRequest) => void;
  onAccepted: () => void;
  onSignedOut: () => void;
}) {
  const requests = useCareRequests();
  useLiveEvents((e) => {
    if (e.type === "care" || e.type === "notification") onAccepted();
  }, true);
  return (
    <>
      <AppLargeTitle eyebrow="Medisense" title={`Welcome, ${user.name.split(" ")[0]}`}>
        <p className="mt-1.5 text-app-body text-ink-700">
          Tell us who needs therapy. When we accept a request, visits and messages open here.
        </p>
      </AppLargeTitle>
      <AppPage className="gap-6!">
        <RequestButtons data={requests.data} onOpen={onOpen} />
        <AppSection title="My Requests">
          <MyRequests requests={requests} onOpen={onOpen} />
        </AppSection>
        <PatientSignInCard />
        <button
          type="button"
          onClick={() => confirmSignOut(onSignedOut)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-semibold text-over hover:bg-over-bg active:scale-[0.98]"
        >
          <Glyph icon="signOut" />
          Sign out
        </button>
      </AppPage>
    </>
  );
}
