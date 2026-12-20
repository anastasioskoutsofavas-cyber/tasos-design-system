// Lights: every case, hand-built in Astro.
import Lights from "@tasos/astro/Lights.astro";
import { story } from "./case.js";

export default { title: "Atoms/Lights", component: Lights };

export const Light = story("lights", "light");
export const Dark = story("lights", "dark");
