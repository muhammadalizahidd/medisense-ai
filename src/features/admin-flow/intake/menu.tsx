"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type MenuItem = {
  label: string;
  icon: LucideIcon;
  danger?: boolean;
  onClick: () => void;
};

/** The actions used less often, behind one button so the main one stands out. */
export function Menu({
  label,
  items,
  note,
  up,
}: {
  label: string;
  items: MenuItem[];
  note?: ReactNode;
  /** Opens above the button, for a footer at the bottom of the window. */
  up?: boolean;
}) {
  const [show, setShow] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!show) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setShow(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShow(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [show]);
  return (
    <div className="relative" ref={box}>
      <Button ref={trigger} aria-expanded={show} onClick={() => setShow((x) => !x)}>
        {label}
        <ChevronDown className="size-4" aria-hidden="true" />
      </Button>
      {show && (
        <div
          className={cn(
            "absolute z-30 w-72 rounded-card border border-border bg-surface p-1 shadow-overlay",
            up ? "bottom-full left-0 mb-1" : "top-full mt-1 max-sm:left-0 sm:right-0",
          )}
        >
          {items.map(({ label: text, icon: Icon, danger, onClick }) => (
            <button
              key={text}
              type="button"
              className={cn(
                "flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-control px-3 text-left text-small",
                danger ? "text-over hover:bg-over-bg" : "text-ink-900 hover:bg-sunken",
              )}
              onClick={() => {
                setShow(false);
                onClick();
              }}
            >
              <Icon className="size-4 flex-none" aria-hidden="true" />
              {text}
            </button>
          ))}
          {note && (
            <div className="mt-1 border-t border-border px-3 py-2.5 text-caption leading-relaxed text-ink-500">
              {note}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
