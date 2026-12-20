// Result: every case, hand-built in Astro. Its cases hold links, so each story is drawn as the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/Result", component: Drawn };

export const Plain = story("result", "plain");
export const Link = story("result", "link");
export const Dark = story("result", "dark");
