// WordPortrait: every case, hand-built in Astro.
import WordPortrait from "@tasos/astro/WordPortrait.astro";
import { story } from "./case.js";

export default { title: "Organisms/WordPortrait", component: WordPortrait };

export const Bust = story("word-portrait", "bust");
export const Dark = story("word-portrait", "dark");
export const Depth = story("word-portrait", "depth");
export const Leaf = story("word-portrait", "leaf");
