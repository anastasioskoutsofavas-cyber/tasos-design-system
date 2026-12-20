// InputBox: every case, hand-built in Astro. Its field is the TextField atom, so each story is drawn as the Astro
// twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/InputBox", component: Drawn };

export const Empty = story("input-box", "empty");
export const Typed = story("input-box", "typed");
export const OneLine = story("input-box", "one-line");
export const Suggestion = story("input-box", "suggestion");
export const Dark = story("input-box", "dark");
