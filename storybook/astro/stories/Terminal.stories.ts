// Terminal: every case, hand-built in Astro. Its cases fill named slots, so each story is drawn as the Astro twin page
// draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Organisms/Terminal", component: Drawn };

export const Empty = story("terminal", "empty");
export const Answered = story("terminal", "answered");
export const Thinking = story("terminal", "thinking");
export const Links = story("terminal", "links");
export const Long = story("terminal", "long");
export const Instead = story("terminal", "instead");
export const Dark = story("terminal", "dark");
