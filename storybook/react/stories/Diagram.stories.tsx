// Diagram: every case, hand-built in React.
import { Diagram } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Organisms/Diagram", component: Diagram };

export const Lanes = story("diagram", "lanes");
export const Plain = story("diagram", "plain");
export const Framed = story("diagram", "framed");
export const Stacked = story("diagram", "stacked");
export const Detail = story("diagram", "detail");
export const LanesDark = story("diagram", "lanes-dark");
