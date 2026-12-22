// Window: every case, hand-built in Astro. Each is drawn in a frame that stands for the screen, so each story is drawn
// as the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Organisms/Window", component: Drawn };

export const Open = story("window", "open");
export const Right = story("window", "right");
export const Folded = story("window", "folded");
export const Zoomed = story("window", "zoomed");
export const Closed = story("window", "closed");
export const ClosedIcon = story("window", "closed-icon");
export const Small = story("window", "small");
export const Dark = story("window", "dark");
