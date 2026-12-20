// TitleBar: every case, hand-built in Astro. Its end slot holds a link, so each story is drawn as the Astro twin page
// draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/TitleBar", component: Drawn };

export const Plain = story("title-bar", "plain");
export const Heading = story("title-bar", "heading");
export const Long = story("title-bar", "long");
export const End = story("title-bar", "end");
export const Dark = story("title-bar", "dark");
