// Key: every case, hand-built in React.
import { Key } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Atoms/Key", component: Key };

export const Esc = story("key", "esc");
export const Enter = story("key", "enter");
export const Arrow = story("key", "arrow");
