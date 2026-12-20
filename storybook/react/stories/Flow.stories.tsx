// Flow: every case, hand-built in React. The component is FlowPart here, as its first case's story is named Flow.
import { Flow as FlowPart } from "@tasos/react";
import { story } from "./case.js";

export default { title: "Molecules/Flow", component: FlowPart };

export const Flow = story("flow", "flow");
export const Logged = story("flow", "logged");
export const Wraps = story("flow", "wraps");
