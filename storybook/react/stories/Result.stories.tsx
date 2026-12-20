// Result: every case, hand-built in React.
import { Result } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/Result", component: Result };

export const Plain = story("result", "plain");
export const Link = story("result", "link");
export const Dark = story("result", "dark");
