import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssFile, jsonFile, kindRules, tokens, tokensToCss } from "../src/index.js";

// The fixtures are the portfolio's own CSS, recorded from its main branch before the tokens moved: the system must
// write exactly what the site wrote.
const readFixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

describe("the CSS the tokens make", () => {
  it("writes the generic CSS the portfolio wrote, byte for byte", () => {
    expect(tokensToCss(tokens)).toBe(readFixture("generic.css"));
  });

  it("writes the project-type rules the portfolio wrote, byte for byte, given its dark surface", () => {
    expect(kindRules(tokens, [".on-dark"])).toBe(readFixture("kinds.css"));
  });

  it("writes no rule that belongs to the portfolio alone", () => {
    for (const s of [".on-dark{", ".on-dark,", " .on-dark", ".flip{", "data-terminal"]) expect(cssFile(tokens)).not.toContain(s);
  });

  it("takes any tokens of the right shape, not only these values", () => {
    const other = { ...tokens, color: { ...tokens.color, action: "#123456" } };
    expect(tokensToCss(other)).toContain("--color-action:#123456;");
    expect(cssFile(other)).toContain("--color-action:#123456;");
    // A project type still names one of the ANSI colours.
    // @ts-expect-error "teal" is no ANSI colour
    expect(() => tokensToCss({ ...tokens, kind: { ...tokens.kind, product: "teal" } })).toThrow();
  });

  it("makes the CSS file from the generic CSS, then the project-type rules", () => {
    expect(cssFile(tokens)).toBe(tokensToCss(tokens) + kindRules(tokens));
  });

  it("writes the tokens to JSON exactly", () => {
    expect(JSON.parse(jsonFile(tokens))).toEqual(tokens);
  });

  it("carries no portfolio content: the window's title stays with the site", () => {
    expect("title" in tokens.terminal.window).toBe(false);
    expect(jsonFile(tokens)).not.toMatch(/London|welcome/);
  });
});
