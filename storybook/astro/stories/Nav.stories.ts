// Nav: every case, hand-built in Astro.
import Nav from "@tasos/astro/Nav.astro";
import { story } from "./case.js";

export default { title: "Organisms/Nav", component: Nav };

export const Home = story("nav", "home");
export const Inside = story("nav", "inside");
export const NothingCurrent = story("nav", "nothing-current");
export const HomeDark = story("nav", "home-dark");
