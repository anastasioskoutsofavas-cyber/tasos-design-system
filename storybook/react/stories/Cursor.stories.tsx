// Cursor: every case, hand-built in React.
import { Cursor } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Atoms/Cursor", component: Cursor };

export const Blinking = story("cursor", "blinking");
export const Still = story("cursor", "still");
export const Dark = story("cursor", "dark");
