// Message: every case, hand-built in React.
import { Message } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/Message", component: Message };

export const Plain = story("message", "plain");
export const Toned = story("message", "toned");
export const Wraps = story("message", "wraps");
export const Dark = story("message", "dark");
