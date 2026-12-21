"use client";

import { Check, Palette } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  DEFAULT_APPEARANCE,
  loadAppearance,
  persistAppearance,
  saveAppearance,
  THEMES,
  type ThemeId,
} from "@/app/theme-script";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { useNavMode } from "@/lib/nav-mode";

/**
 * Page, sidebar and accent of each theme, for the swatches only. These preview other themes, so
 * they can't come from the active tokens.
 */
const swatches: Record<ThemeId, [string, string, string]> = {
  "premium-light": ["#F6F4EF", "#EFECE5", "#1570EF"], // design-ok: preview of another theme
  "clinical-blue": ["#F4F8FE", "#F4F8FE", "#1570EF"], // design-ok: preview of another theme
  green: ["#F2FAF5", "#F2FAF5", "#08844A"], // design-ok: preview of another theme
  "clinical-ink": ["#EDF2F0", "#FFFFFF", "#097739"], // design-ok: preview of another theme
  "navy-rail": ["#EEF5F2", "#172B36", "#0D7A43"], // design-ok: preview of another theme
  mint: ["#EEF7F2", "#FFFFFF", "#0D7A43"], // design-ok: preview of another theme
  sand: ["#F1EADC", "#E9E0CE", "#1570EF"], // design-ok: preview of another theme
  slate: ["#E6E9EE", "#1E2733", "#1570EF"], // design-ok: preview of another theme
  "warm-editorial": ["#F5F3EE", "#0A0B0D", "#C9A96A"], // design-ok: preview of another theme
  "olive-green": ["#F5F1EA", "#EFEAE1", "#2E5A4C"], // design-ok: preview of another theme
  "high-contrast": ["#FFFFFF", "#FFFFFF", "#1570EF"], // design-ok: preview of another theme
  "premium-dark": ["#161616", "#121212", "#2F6BEB"], // design-ok: preview of another theme
  midnight: ["#0E1626", "#0B1220", "#2F6BEB"], // design-ok: preview of another theme
  oled: ["#000000", "#000000", "#2F6BEB"], // design-ok: preview of another theme
};

const ids = Object.keys(THEMES) as ThemeId[];
/** The patient portal's own look: mint page, navy rail, pink accent. */
const BRAND_SWATCH = ["#eef9fb", "#1b1a2e", "#d4145f"];
const groups = [
  { label: "Light", ids: ids.filter((id) => !THEMES[id].dark) },
  { label: "Dark", ids: ids.filter((id) => THEMES[id].dark) },
];

/** The theme on <html>, kept in step by watching its data-theme attribute. */
function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const activeTheme = () => document.documentElement.dataset.theme ?? DEFAULT_APPEARANCE.theme;

/**
 * Quick theme choice from any screen. The full Appearance settings (accent, typeface, density,
 * text size, match system) come with the Appearance page.
 */
export function ThemeMenu({
  floating = false,
  onAccent = false,
  brand,
}: {
  /** A labelled pill for pages without the top bar (the mobile apps). */
  floating?: boolean;
  /** White on a bar filled with the accent colour (the patient portal). */
  onAccent?: boolean;
  /**
   * The patient portal's own Medisense look, offered first. While it is on, no site theme is
   * ticked; picking a site theme turns it off.
   */
  brand?: { active: boolean; onChange: (on: boolean) => void };
}) {
  const theme = useSyncExternalStore(subscribe, activeTheme, () => DEFAULT_APPEARANCE.theme);
  const navMode = useNavMode();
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

  function choose(id: ThemeId) {
    // Choosing a theme brings its paired accent with it.
    const next = { ...loadAppearance(), theme: id, accent: "paired" as const };
    saveAppearance(next);
    persistAppearance(next);
    brand?.onChange(false);
  }
  const ticked = (id: ThemeId) => !brand?.active && theme === id;

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label="Appearance"
        title="Appearance"
        onClick={() => setOpen(!open)}
        // cn() only joins classes, so each look carries its own colours: no clashing hovers.
        className={cn(
          "flex cursor-pointer items-center justify-center transition-colors duration-(--duration-fast)",
          floating
            ? "h-10 gap-1.5 rounded-full border border-border bg-surface px-3 text-small font-medium text-ink-700 shadow-overlay hover:text-ink-900"
            : onAccent
              ? cn(
                  "size-9 rounded-full text-on-accent hover:bg-on-accent/15 active:bg-on-accent/25",
                  open && "bg-on-accent/20",
                )
              : "size-9 rounded-control text-ink-700 hover:bg-sunken hover:text-ink-900",
        )}
      >
        <Palette className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        {floating && "Appearance"}
      </button>
      {open && (
        <div
          ref={panel}
          className="absolute top-11 right-0 z-30 max-h-[70vh] w-64 overflow-y-auto rounded-card border border-border bg-raised p-1.5 text-ink-900 shadow-overlay"
        >
          <h2 className="px-2.5 pt-1.5 pb-1 text-small font-semibold">Theme</h2>
          {brand && (
            <div role="radiogroup" aria-label="Portal look">
              <p className="px-2.5 pt-2 pb-1 label-caps">Patient portal</p>
              <button
                type="button"
                role="radio"
                aria-checked={brand.active}
                onClick={() => brand.onChange(true)}
                className={cn(
                  "flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-left text-small text-ink-900",
                  brand.active ? "bg-accent-tint font-semibold" : "hover:bg-canvas",
                )}
              >
                <span aria-hidden="true" className="flex flex-none -space-x-1">
                  {BRAND_SWATCH.map((colour) => (
                    <i
                      key={colour}
                      style={{ backgroundColor: colour }}
                      className="size-4 rounded-full ring-2 ring-raised"
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1 truncate">Medisense</span>
                {brand.active && (
                  <Check
                    className="size-4 flex-none text-accent"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          )}
          {groups.map((group) => (
            <div key={group.label} role="radiogroup" aria-label={`${group.label} themes`}>
              <p className="px-2.5 pt-2 pb-1 label-caps">{group.label}</p>
              {group.ids.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={ticked(id)}
                  onClick={() => choose(id)}
                  className={cn(
                    "flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-left text-small text-ink-900",
                    ticked(id) ? "bg-accent-tint font-semibold" : "hover:bg-canvas",
                  )}
                >
                  <span aria-hidden="true" className="flex flex-none -space-x-1">
                    {swatches[id].map((colour, i) => (
                      <i
                        key={i}
                        style={{ backgroundColor: colour }}
                        className="size-4 rounded-full ring-2 ring-raised"
                      />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{THEMES[id].name}</span>
                  {ticked(id) && (
                    <Check
                      className="size-4 flex-none text-accent"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}
            </div>
          ))}
          {!floating && !brand && (
            <div className="mt-1 border-t border-border px-1 pt-2 pb-1">
              <p className="px-1.5 pb-1.5 label-caps">Navigation</p>
              <Segmented
                label="Navigation"
                value={navMode === "side" ? "side" : "top"}
                onChange={(nav) => {
                  const next = { ...loadAppearance(), nav, navChosen: true };
                  saveAppearance(next);
                  persistAppearance(next);
                }}
                options={[
                  { id: "top", label: "Top bar" },
                  { id: "side", label: "Side bar" },
                ]}
              />
            </div>
          )}
          {/* The profile page isn't open to everyone who uses an app, so the apps leave it out. */}
          {!floating && !brand && (
            <Link
              href="/profile#appearance"
              onClick={() => setOpen(false)}
              className="mt-1.5 flex h-9 items-center justify-center rounded-control border-t border-border text-small font-semibold text-accent hover:bg-sunken hover:no-underline"
            >
              All appearance settings
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
