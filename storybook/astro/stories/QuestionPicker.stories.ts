// QuestionPicker: every case, hand-built in Astro. Its question is a named slot, so each story is drawn as the Astro
// twin page draws it.
import Drawn from "../../../packages/astro/test/app/src/Drawn.astro";
import { story } from "./case.js";

export default { title: "Molecules/QuestionPicker", component: Drawn };

export const Plain = story("question-picker", "plain");
export const Picked = story("question-picker", "picked");
export const Other = story("question-picker", "other");
export const OtherTyped = story("question-picker", "other-typed");
export const NoHint = story("question-picker", "no-hint");
export const Focus = story("question-picker", "focus");
export const Dark = story("question-picker", "dark");
