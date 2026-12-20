// Footer: every case, hand-built in Astro. Its lines hold links and its command a slot of its own, so each story is
// drawn as the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Organisms/Footer", component: Drawn };

export const Full = story("footer", "full");
export const StatusOnly = story("footer", "status-only");
export const Room = story("footer", "room");
export const FullDark = story("footer", "full-dark");
