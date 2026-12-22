// Diagram: every case, hand-built in Astro. A board needs room and a stacked drawing a phone's column, so each story is
// drawn in its case's own element, as the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Organisms/Diagram", component: Drawn };

export const Lanes = story("diagram", "lanes");
export const Plain = story("diagram", "plain");
export const Framed = story("diagram", "framed");
export const Stacked = story("diagram", "stacked");
export const Detail = story("diagram", "detail");
export const LanesDark = story("diagram", "lanes-dark");
