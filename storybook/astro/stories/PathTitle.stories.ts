// PathTitle: every case, hand-built in Astro. How far you've read is a page's: the browser tests draw it on pages of
// their own.
import PathTitle from "@tasos/astro/PathTitle.astro";
import { story } from "./case.js";

export default { title: "Molecules/PathTitle", component: PathTitle };

export const Zsh = story("path-title", "zsh");
export const Long = story("path-title", "long");
export const Dark = story("path-title", "dark");
