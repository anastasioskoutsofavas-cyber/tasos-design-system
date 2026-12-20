// QuestionPicker: every case, hand-built in React.
import { QuestionPicker } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/QuestionPicker", component: QuestionPicker };

export const Plain = story("question-picker", "plain");
export const Picked = story("question-picker", "picked");
export const Other = story("question-picker", "other");
export const OtherTyped = story("question-picker", "other-typed");
export const NoHint = story("question-picker", "no-hint");
export const Focus = story("question-picker", "focus");
export const Dark = story("question-picker", "dark");
