import { describe, expect, it } from "vitest";
import { tokens, toneVar, type Tone } from "../src/index.js";

// A part drawn in a tone (a message's dot, a status word, a status line's item) names the colour's custom property,
// so the page's theme picks the shade: the light one, or the dark one under [data-theme="dark"].
describe("tones", () => {
  it("a tone names its colour's custom property", () => {
    expect(toneVar("green")).toBe("var(--ansi-green)");
    expect(toneVar("muted")).toBe("var(--color-muted)");
    expect(toneVar("action")).toBe("var(--color-action)");
    expect(toneVar("ink")).toBe("var(--color-ink)");
  });

  it("every terminal colour is a tone", () => {
    const ansi = Object.keys(tokens.ansi) as Tone[];
    expect(ansi.map(toneVar)).toEqual(ansi.map((name) => `var(--ansi-${name})`));
  });
});
