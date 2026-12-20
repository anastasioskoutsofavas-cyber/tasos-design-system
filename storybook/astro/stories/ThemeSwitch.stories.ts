// Theme Switch: every case, hand-built in Astro.
import ThemeSwitch from "@tasos/astro/ThemeSwitch.astro";
import { story } from "./case.js";

export default { title: "Atoms/Theme Switch", component: ThemeSwitch };

export const Light = story("theme-switch", "light");
export const Dark = story("theme-switch", "dark");
export const Hover = story("theme-switch", "hover");
export const Focus = story("theme-switch", "focus");
export const DarkFocus = story("theme-switch", "dark-focus");
