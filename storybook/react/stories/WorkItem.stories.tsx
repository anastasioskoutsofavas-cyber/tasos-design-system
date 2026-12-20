// WorkItem: every case, hand-built in React, each in a list of its own; the cards in a page showing cards.
import { WorkItem } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/WorkItem", component: WorkItem };

export const Row = story("work-item", "row");
export const RowLong = story("work-item", "row-long");
export const Card = story("work-item", "card");
export const CardLongName = story("work-item", "card-long-name");
export const RowDark = story("work-item", "row-dark");
export const CardDark = story("work-item", "card-dark");
