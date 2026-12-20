import type { Case } from "./case.js";
import { cursor } from "./cursor.js";
import { glyph } from "./glyph.js";
import { key } from "./key.js";
import { lights } from "./lights.js";
import { link } from "./link.js";
import { textField } from "./text-field.js";
import { themeSwitch } from "./theme-switch.js";

export type { Case } from "./case.js";

/** Every component's cases, by the component's name (its data-part). */
export const cases = { glyph, lights, cursor, key, link, "theme-switch": themeSwitch, "text-field": textField } satisfies Record<string, Case[]>;

/** A component that has cases. */
export type Atom = keyof typeof cases;
