import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE, ROLE_NAV_KEY, roleNav, ThemeScript } from "./theme-script";

/** Runs the script that sets the look before first paint, against a stand-in page. */
function run(saved: Record<string, unknown> | null, stored: Record<string, string> = {}) {
  const attrs: Record<string, string> = {};
  const html = {
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
    hasAttribute: () => false,
    style: { setProperty: () => undefined },
    dataset: {},
  };
  const window = {
    __MS_APPEARANCE__: saved,
    matchMedia: () => ({ matches: false, addEventListener: () => undefined }),
    addEventListener: () => undefined,
  } as Record<string, unknown>;
  window.self = window;
  window.top = window;
  const source = (ThemeScript().props as { dangerouslySetInnerHTML: { __html: string } })
    .dangerouslySetInnerHTML.__html;
  const storage = { getItem: (k: string) => stored[k] ?? null, setItem: () => undefined };
  new Function("window", "document", "localStorage", source)(
    window,
    { documentElement: html },
    storage,
  );
  return attrs;
}

describe("top navigation is the default", () => {
  it("defaults to the top bar", () => {
    expect(DEFAULT_APPEARANCE.nav).toBe("top");
    expect(run(null)["data-nav"]).toBe("top");
  });

  it("reads an appearance saved before the setting existed as the top bar", () => {
    const old: Record<string, unknown> = { ...DEFAULT_APPEARANCE, theme: "navy-rail" };
    delete old.nav;
    expect(run(old)["data-nav"]).toBe("top");
  });

  it("keeps a saved choice of the side bar", () => {
    expect(run({ ...DEFAULT_APPEARANCE, nav: "side" })["data-nav"]).toBe("side");
  });

  it("treats anything else as the top bar", () => {
    expect(run({ ...DEFAULT_APPEARANCE, nav: "bottom" })["data-nav"]).toBe("top");
  });
});

describe("the role decides the menu side until the person picks", () => {
  it("puts admins on the side bar and therapists on the top bar", () => {
    expect(roleNav("admin")).toBe("side");
    expect(roleNav("therapist")).toBe("top");
  });

  it("uses the signed-in role's side when nothing was picked", () => {
    expect(run(DEFAULT_APPEARANCE, { [ROLE_NAV_KEY]: "side" })["data-nav"]).toBe("side");
    expect(run(DEFAULT_APPEARANCE, { [ROLE_NAV_KEY]: "top" })["data-nav"]).toBe("top");
  });

  it("keeps a top bar the person picked themselves", () => {
    const picked = { ...DEFAULT_APPEARANCE, nav: "top", navChosen: true };
    expect(run(picked, { [ROLE_NAV_KEY]: "side" })["data-nav"]).toBe("top");
  });
});
