"use client";

import { Check, Palette } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { APP_THEMES, setAppTheme, useAppTheme } from "./app-theme";

/** The floating Appearance pill beside the patient phone: the app's two themes, nothing else. */
export function AppThemeMenu() {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label="Appearance"
        title="Appearance"
        onClick={() => setOpen(!open)}
        className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-surface px-3 text-small font-medium text-ink-700 shadow-overlay transition-colors duration-(--duration-fast) hover:text-ink-900"
      >
        <Palette className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        Appearance
      </button>
      {open && (
        <div
          ref={panel}
          className="absolute top-11 right-0 z-30 w-64 rounded-card border border-border bg-raised p-1.5 shadow-overlay"
        >
          <h2 className="px-2.5 pt-1.5 pb-1 text-small font-semibold">App theme</h2>
          <div role="radiogroup" aria-label="App theme">
            {APP_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={theme === t.id}
                onClick={() => setAppTheme(t.id)}
                className={cn(
                  "flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left text-small text-ink-900",
                  theme === t.id ? "bg-accent-tint font-semibold" : "hover:bg-canvas",
                )}
              >
                <span aria-hidden="true" className="flex flex-none -space-x-1">
                  {t.swatches.map((colour) => (
                    <i
                      key={colour}
                      style={{ backgroundColor: colour }}
                      className="size-4 rounded-full ring-2 ring-raised"
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{t.label}</span>
                  <span className="block truncate text-caption font-normal text-ink-500">
                    {t.description}
                  </span>
                </span>
                {theme === t.id && (
                  <Check
                    className="size-4 flex-none text-accent"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
