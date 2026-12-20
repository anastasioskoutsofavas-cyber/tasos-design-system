// A question's letters and keys, as Claude Code's questions take them. Moved from the portfolio with its assertions;
// attachChoice, which needs a page, is tested in real browsers (test/twins/question-picker.spec.ts).
import { describe, expect, it } from "vitest";
import { letter, optionForKey } from "../src/index.js";

describe("a question's options", () => {
  it("letters options A, B, C…", () => {
    expect([0, 1, 2, 25].map(letter)).toEqual(["A", "B", "C", "Z"]);
  });

  it("picks an option by its letter, either case, or by its number, as Claude Code's questions do", () => {
    expect(optionForKey("b", 4)).toBe(1);
    expect(optionForKey("B", 4)).toBe(1);
    expect(optionForKey("1", 4)).toBe(0);
    expect(optionForKey("4", 4)).toBe(3);
    for (const k of ["e", "5", "0", "Enter", " ", "ArrowDown"]) expect(optionForKey(k, 4), k).toBe(-1);
  });
});
