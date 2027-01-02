// Filter: every case, hand-built in React.
import { Filter } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/Filter", component: Filter };

export const All = story("filter", "all");
export const Type = story("filter", "type");
export const Word = story("filter", "word");
export const End = story("filter", "end");
export const Narrow = story("filter", "narrow");
export const Dark = story("filter", "dark");
export const Counted = story("filter", "counted");
export const CountedNarrow = story("filter", "counted-narrow");
