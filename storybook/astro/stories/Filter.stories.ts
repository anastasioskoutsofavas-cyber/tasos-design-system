// Filter: every case, hand-built in Astro. Its narrow case is drawn in a phone's column, so each story is drawn as
// the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/Filter", component: Drawn };

export const All = story("filter", "all");
export const Type = story("filter", "type");
export const Word = story("filter", "word");
export const End = story("filter", "end");
export const Narrow = story("filter", "narrow");
export const Dark = story("filter", "dark");
export const Counted = story("filter", "counted");
export const CountedNarrow = story("filter", "counted-narrow");
