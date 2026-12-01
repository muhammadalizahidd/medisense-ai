"use client";

import { useRef, useState } from "react";
import { useAppKind } from "../app-kind";
import { AppNavBar } from "./nav-bar";

/**
 * A full portal screen inside the app: the same screen and data as the web, with the app's own
 * back button. Pages opened here hide the desktop sidebar and top bar (html[data-embedded]).
 */
export function AppWebView({
  title,
  href,
  onClose,
}: {
  title: string;
  href: string;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // The page it opened on; Back steps back through pages opened inside it before closing.
  const first = useRef<string | null>(null);
  const back = () => {
    try {
      const w = frame.current?.contentWindow;
      if (w && first.current && w.location.href !== first.current) {
        w.history.back();
        return;
      }
    } catch {
      // A page from elsewhere can't be read; Back then simply closes it.
    }
    onClose();
  };
  const kind = useAppKind();
  // The page takes the app's look (its Medisense or Green theme) when it knows which app it is in.
  const src = `${href}${href.includes("?") ? "&" : "?"}embed=1${kind ? `&app=${kind}` : ""}`;
  return (
    <div data-app-screen className="absolute inset-0 z-40 flex flex-col bg-page app-safe-top">
      <AppNavBar title={title} onBack={back} alwaysTitle />
      <div className="relative min-h-0 flex-1">
        {/* Behind the page: it shows until the page paints over it, not until every file loads. */}
        {!loaded && (
          <div className="absolute inset-0 flex flex-col gap-3 p-4" aria-hidden="true">
            <div className="h-24 animate-pulse rounded-card bg-sunken" />
            <div className="h-40 animate-pulse rounded-card bg-sunken" />
            <div className="h-40 animate-pulse rounded-card bg-sunken" />
          </div>
        )}
        <iframe
          title={title}
          src={src}
          ref={frame}
          onLoad={() => {
            setLoaded(true);
            try {
              first.current ??= frame.current?.contentWindow?.location.href ?? null;
            } catch {
              first.current = null;
            }
          }}
          allow="camera; microphone; display-capture; autoplay"
          className="absolute inset-0 size-full border-0 bg-transparent"
        />
      </div>
    </div>
  );
}
