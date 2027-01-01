// WorkTable: every case, hand-built in Astro. Its cards are drawn in a page showing cards, so each story is drawn as
// the Astro twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Organisms/WorkTable", component: Drawn };

export const Rows = story("work-table", "rows");
export const Cards = story("work-table", "cards");
export const RowsNarrowed = story("work-table", "rows-narrowed");
export const CardsNarrowed = story("work-table", "cards-narrowed");
export const CardsDark = story("work-table", "cards-dark");
