// ViewSwitch: every case, hand-built in Astro.
import ViewSwitch from "@tasos/astro/ViewSwitch.astro";
import { story } from "./case.js";

export default { title: "Molecules/ViewSwitch", component: ViewSwitch };

export const First = story("view-switch", "first");
export const Second = story("view-switch", "second");
export const Three = story("view-switch", "three");
export const Dark = story("view-switch", "dark");
