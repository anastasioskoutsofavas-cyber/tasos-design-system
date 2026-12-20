// Nav: every case, hand-built in React.
import { Nav } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Organisms/Nav", component: Nav };

export const Home = story("nav", "home");
export const Inside = story("nav", "inside");
export const NothingCurrent = story("nav", "nothing-current");
export const HomeDark = story("nav", "home-dark");
