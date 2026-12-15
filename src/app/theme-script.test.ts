import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE, ThemeScript } from "./theme-script";

/** Runs the script that sets the look before first paint, against a stand-in page. */
function run(saved: Record<string, unknown> | null) {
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
  const storage = { getItem: () => null, setItem: () => undefined };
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
