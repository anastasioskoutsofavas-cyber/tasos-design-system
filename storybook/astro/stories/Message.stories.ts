// Message: every case, hand-built in Astro. Its cases hold links, so each story is drawn as the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/Message", component: Drawn };

export const Plain = story("message", "plain");
export const Toned = story("message", "toned");
export const Wraps = story("message", "wraps");
export const Dark = story("message", "dark");
