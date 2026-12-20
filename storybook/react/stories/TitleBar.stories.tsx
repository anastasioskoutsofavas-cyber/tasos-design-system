// TitleBar: every case, hand-built in React.
import { TitleBar } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/TitleBar", component: TitleBar };

export const Plain = story("title-bar", "plain");
export const Heading = story("title-bar", "heading");
export const Long = story("title-bar", "long");
export const End = story("title-bar", "end");
export const Dark = story("title-bar", "dark");
