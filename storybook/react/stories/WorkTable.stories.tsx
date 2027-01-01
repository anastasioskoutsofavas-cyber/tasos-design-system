// WorkTable: every case, hand-built in React.
import { WorkTable } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Organisms/WorkTable", component: WorkTable };

export const Rows = story("work-table", "rows");
export const Cards = story("work-table", "cards");
export const RowsNarrowed = story("work-table", "rows-narrowed");
export const CardsNarrowed = story("work-table", "cards-narrowed");
export const CardsDark = story("work-table", "cards-dark");
