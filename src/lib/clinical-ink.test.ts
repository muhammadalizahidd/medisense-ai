import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "./appearance";

/**
 * Clinical Ink is the default look, so its text pairs are checked against WCAG AA here, and every
 * token it sets must exist in the theme it was copied from (no component finds a missing value).
 */
const css = readFileSync("src/app/globals.css", "utf8");

function block(selector: RegExp) {
  const found = css.match(new RegExp(`${selector.source}\\s*\\{([\\s\\S]*?)\\n\\}`));
  if (!found) throw new Error(`No block for ${selector.source}`);
  return new Map(
    [...found[1]!.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  );
}

const ink = block(/:root\[data-theme="clinical-ink"\]/);
const navy = block(/:root\[data-theme="navy-rail"\]/);
const shared = block(/@theme static/);
const get = (name: string) => {
  const value = ink.get(`--color-${name}`) ?? shared.get(`--color-${name}`);
  if (!value?.startsWith("#")) throw new Error(`--color-${name} has no colour`);
  return value;
};

const AA = 4.5;

describe("Clinical Ink", () => {
  it("sets every token Navy rail sets", () => {
    expect([...navy.keys()].filter((k) => !ink.has(k))).toEqual([]);
  });

  it("defines every new token for every theme", () => {
    for (const name of [
      "select",
      "on-select",
      "select-hover",
      "avatar",
      "on-avatar",
      "track",
      "program-ndis",
      "program-ndis-bg",
      "visit-session",
      "visit-meeting",
      "visit-discharge",
    ])
      expect(shared.has(`--color-${name}`), name).toBe(true);
  });

  it.each([
    ["ink-900", "page"],
    ["ink-900", "surface"],
    ["ink-900", "sunken"],
    ["ink-700", "page"],
    ["ink-700", "surface"],
    ["ink-500", "page"],
    ["ink-500", "surface"],
    ["ink-500", "sunken"],
    ["ink-400", "surface"],
    ["accent", "surface"],
    ["accent", "page"],
    ["accent", "accent-tint"],
    ["on-accent", "accent-fill"],
    ["on-select", "select"],
    ["on-select", "select-hover"],
    ["on-avatar", "avatar"],
    ["sidebar-ink", "sidebar"],
    ["sidebar-muted", "sidebar"],
    ["sidebar-ink", "sidebar-hover"],
    ["sidebar-active-ink", "sidebar-active"],
    ["healthy", "healthy-bg"],
    ["watch", "watch-bg"],
    ["over", "over-bg"],
    ["available", "available-bg"],
    ["over", "surface"],
    ["program-ndis", "program-ndis-bg"],
    ["program-aged", "program-aged-bg"],
    ["program-workers", "program-workers-bg"],
    ["program-early", "program-early-bg"],
    ["program-private", "program-private-bg"],
  ])("%s on %s is readable", (text, background) => {
    expect(contrast(get(text), get(background))).toBeGreaterThanOrEqual(AA);
  });
});
