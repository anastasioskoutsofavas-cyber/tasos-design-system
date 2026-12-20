// Link: every case, hand-built in Astro.
import Link from "@tasos/astro/Link.astro";
import { story } from "./case.js";

export default { title: "Atoms/Link", component: Link };

export const Plain = story("link", "plain");
export const Hover = story("link", "hover");
export const Focus = story("link", "focus");
export const Dark = story("link", "dark");
export const DarkFocus = story("link", "dark-focus");
