"use client";

import { useEffect, useState } from "react";

/** The current time, refreshed every 30 seconds, for the "now" line. Null until the page is live. */
export function useMinute(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = window.setInterval(tick, 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}
