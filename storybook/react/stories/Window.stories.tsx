// Window: every case, hand-built in React.
import { Window } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Organisms/Window", component: Window };

export const Open = story("window", "open");
export const Right = story("window", "right");
export const Folded = story("window", "folded");
export const Zoomed = story("window", "zoomed");
export const Closed = story("window", "closed");
export const ClosedIcon = story("window", "closed-icon");
export const Small = story("window", "small");
export const Dark = story("window", "dark");
