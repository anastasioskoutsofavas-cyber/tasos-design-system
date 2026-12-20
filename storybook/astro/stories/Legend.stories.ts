// Legend: every case, hand-built in Astro.
import Legend from "@tasos/astro/Legend.astro";
import { story } from "./case.js";

export default { title: "Molecules/Legend", component: Legend };

export const All = story("legend", "all");
export const Dark = story("legend", "dark");
