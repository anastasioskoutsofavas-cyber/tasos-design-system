// InputBox: every case, hand-built in React.
import { InputBox } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/InputBox", component: InputBox };

export const Empty = story("input-box", "empty");
export const Typed = story("input-box", "typed");
export const OneLine = story("input-box", "one-line");
export const Suggestion = story("input-box", "suggestion");
export const Dark = story("input-box", "dark");
