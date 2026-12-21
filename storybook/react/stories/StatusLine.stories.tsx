// StatusLine: every case, hand-built in React.
import { StatusLine } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/StatusLine", component: StatusLine };

export const Plain = story("status-line", "plain");
export const Link = story("status-line", "link");
export const Action = story("status-line", "action");
export const Dark = story("status-line", "dark");
