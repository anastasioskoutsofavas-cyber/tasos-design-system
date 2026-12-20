// Key: every case, hand-built in Astro.
import Key from "@tasos/astro/Key.astro";
import { story } from "./case.js";

export default { title: "Atoms/Key", component: Key };

export const Esc = story("key", "esc");
export const Enter = story("key", "enter");
export const Arrow = story("key", "arrow");
