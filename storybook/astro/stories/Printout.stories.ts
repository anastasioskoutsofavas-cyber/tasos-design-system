// Printout: every case, hand-built in Astro.
import Printout from "@tasos/astro/Printout.astro";
import { story } from "./case.js";

export default { title: "Organisms/Printout", component: Printout };

export const Plain = story("printout", "plain");
export const Lists = story("printout", "lists");
export const Links = story("printout", "links");
export const Picks = story("printout", "picks");
export const Kind = story("printout", "kind");
export const Dark = story("printout", "dark");
