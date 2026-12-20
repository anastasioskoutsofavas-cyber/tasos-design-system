// Status: every case, hand-built in React.
import { Status } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/Status", component: Status };

export const Still = story("status", "still");
export const Noted = story("status", "noted");
export const Toned = story("status", "toned");
export const Spin = story("status", "spin");
export const Dark = story("status", "dark");
