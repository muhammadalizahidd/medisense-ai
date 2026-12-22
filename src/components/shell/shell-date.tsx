"use client";

import { useSyncExternalStore } from "react";
import { longDate } from "@/lib/clock";

const subscribe = () => () => {};

/**
 * The shell is prerendered once, so today's date can't be written into its HTML. The server
 * snapshot is empty and the browser fills it in, which also keeps hydration matching.
 */
export function ShellDate({ className }: { className?: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => longDate(0),
    () => "",
  );
  return <span className={className}>{text}</span>;
}
