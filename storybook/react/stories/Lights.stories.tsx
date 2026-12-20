// Lights: every case, hand-built in React.
import { Lights } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Atoms/Lights", component: Lights };

export const Light = story("lights", "light");
export const Dark = story("lights", "dark");
