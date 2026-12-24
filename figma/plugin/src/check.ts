// Check: every value drawn, tied to a variable, plain with its reason, or neither.
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { walkOver } from "./draw.ts";
import type { Found } from "./settle.ts";

export interface Checked {
  /** How many values are tied to a variable or a style. */
  tied: number;
  /** Plain ones, each with the code's reason. */
  plain: Found[];
  /** Those that aren't as the code has them. */
  unexplained: Found[];
}

/** Looks at everything the kit has in the file that is open. It writes nothing. */
export async function check(kit: Kit): Promise<Checked> {
  const { tied, plain, unexplained } = await walkOver(kit, false);
  return { tied, plain, unexplained };
}
