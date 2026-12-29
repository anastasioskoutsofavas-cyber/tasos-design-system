// What the test pages put on window for the tests to read.
import type { Mounted, Portrait } from "../../src/index.js";

declare global {
  interface Window {
    /** The canvas as a PNG data URL: two pages that draw the same pixels give the same string. */
    pixels(): string;
    portrait: Portrait;
    /** The motion page: how often each letter was drawn since the last time it was asked, by its place on the sheet. */
    drawnLetters(): Record<number, number>;
    /** The motion page: stops the portrait. */
    stop(): void;
    /** The motion page: changes the portrait that is running. */
    change: Mounted["set"];
    resolveColour(value: string, fallback: string): string;
    /** The element page: gives the element its words, when the page held them back. */
    give(): void;
    /** The element and motion pages: how many frames its canvas has drawn. */
    fills(): number;
  }
}

export {};
