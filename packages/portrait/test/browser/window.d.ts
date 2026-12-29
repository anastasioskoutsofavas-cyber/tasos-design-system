// What the test pages put on window for the tests to read.
import type { Mounted, Portrait } from "../../src/index.js";

declare global {
  interface Window {
    /** The canvas as a PNG data URL: two pages that draw the same pixels give the same string. */
    pixels(): string;
    portrait: Portrait;
    /** The motion page: how much of its picture was drawn since the last time it was asked, 1 for all of it once. */
    drawnArea(): number;
    /** The motion page: from now on, what each frame leaves on the canvas is kept until the next has drawn. */
    keepLast(): void;
    /** The most that the last frame changed a pixel, of 255, and how much of the picture it drew. */
    lastChange(): { most: number; last: number };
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
