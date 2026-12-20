// WorkList: every case, hand-built in Astro. Its cards are drawn in a page showing cards, so each story is drawn as
// the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Organisms/WorkList", component: Drawn };

export const Rows = story("work-list", "rows");
export const Cards = story("work-list", "cards");
export const Start = story("work-list", "start");
export const RowsDark = story("work-list", "rows-dark");
export const CardsDark = story("work-list", "cards-dark");
