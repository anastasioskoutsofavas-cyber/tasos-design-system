// Terminal: every case, hand-built in React.
import { Terminal } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Organisms/Terminal", component: Terminal };

export const Empty = story("terminal", "empty");
export const Answered = story("terminal", "answered");
export const Thinking = story("terminal", "thinking");
export const Links = story("terminal", "links");
export const Long = story("terminal", "long");
export const Instead = story("terminal", "instead");
export const Dark = story("terminal", "dark");
