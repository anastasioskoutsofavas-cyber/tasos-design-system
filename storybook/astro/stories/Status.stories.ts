// Status: every case, hand-built in Astro. Its note is a named slot, so each story is drawn as the Astro twin page
// draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/Status", component: Drawn };

export const Still = story("status", "still");
export const Noted = story("status", "noted");
export const Toned = story("status", "toned");
export const Spin = story("status", "spin");
export const Dark = story("status", "dark");
