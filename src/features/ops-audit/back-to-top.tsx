"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A round "back to top" button at the bottom left of the content, for the long audit pages.
 * It shows once the reader is about one screen down and sits clear of the sidebar or rail.
 */
export function BackToTop() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const check = () => setShown(window.scrollY > window.innerHeight * 0.9);
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  return (
    <button
      type="button"
      aria-label="Back to top"
      title="Back to top"
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
      onClick={() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      }}
      className={cn(
        "fixed bottom-6 left-4 z-20 flex size-12 cursor-pointer items-center justify-center rounded-full bg-accent-fill text-on-accent shadow-overlay ring-4 ring-surface transition-[opacity,transform,background-color] duration-(--duration-base) ease-(--ease-out) hover:bg-accent-fill-hover active:scale-[0.96] motion-reduce:transition-none md:left-[calc(var(--rail-w)+1.5rem)] xl:left-[calc(var(--sidebar-w)+1.5rem)] print:hidden",
        shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
      )}
    >
      <ArrowUp className="size-5" strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
}
