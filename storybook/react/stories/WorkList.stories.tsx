// WorkList: every case, hand-built in React.
import { WorkList } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Organisms/WorkList", component: WorkList };

export const Rows = story("work-list", "rows");
export const Cards = story("work-list", "cards");
export const Start = story("work-list", "start");
export const RowsDark = story("work-list", "rows-dark");
export const CardsDark = story("work-list", "cards-dark");
