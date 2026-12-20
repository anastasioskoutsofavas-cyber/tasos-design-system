// WorkItem: every case, hand-built in Astro. What was done comes in a named slot, so each story is drawn as the Astro
// twin page draws it: in a list of its own, the cards in a page showing cards.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/WorkItem", component: Drawn };

export const Row = story("work-item", "row");
export const RowLong = story("work-item", "row-long");
export const Card = story("work-item", "card");
export const CardLongName = story("work-item", "card-long-name");
export const RowDark = story("work-item", "row-dark");
export const CardDark = story("work-item", "card-dark");
