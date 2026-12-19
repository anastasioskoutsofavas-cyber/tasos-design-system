// What the test pages put on window for the tests to read.
import type { Portrait } from "../../src/index.js";

declare global {
  interface Window {
    /** The canvas as a PNG data URL: two pages that draw the same pixels give the same string. */
    pixels(): string;
    portrait: Portrait;
    resolveColour(value: string, fallback: string): string;
  }
}

export {};
