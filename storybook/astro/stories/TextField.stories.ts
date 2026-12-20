// Text Field: every case, hand-built in Astro.
import TextField from "@tasos/astro/TextField.astro";
import { story } from "./case.js";

export default { title: "Atoms/Text Field", component: TextField };

export const Empty = story("text-field", "empty");
export const Typed = story("text-field", "typed");
export const ThreeLines = story("text-field", "three-lines");
export const Focus = story("text-field", "focus");
export const Dark = story("text-field", "dark");
