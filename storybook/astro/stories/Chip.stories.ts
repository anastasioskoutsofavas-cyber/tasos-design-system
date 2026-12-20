// Chip: every case, hand-built in Astro.
import Chip from "@tasos/astro/Chip.astro";
import { story } from "./case.js";

export default { title: "Molecules/Chip", component: Chip };

export const Step = story("chip", "step");
export const Person = story("chip", "person");
export const Focus = story("chip", "focus");
export const Outcome = story("chip", "outcome");
export const Dark = story("chip", "dark");
