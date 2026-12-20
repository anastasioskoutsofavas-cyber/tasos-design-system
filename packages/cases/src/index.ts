import type { Case } from "./case.js";
import { glyph } from "./glyph.js";

export type { Case } from "./case.js";

/** Every component's cases, by the component's name (its data-part). */
export const cases = { glyph } satisfies Record<string, Case[]>;

/** A component that has cases. */
export type Atom = keyof typeof cases;
