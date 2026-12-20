// Flow: every case, hand-built in Astro. The component is FlowPart here, as its first case's story is named Flow.
import FlowPart from "@tasos/astro/Flow.astro";
import { story } from "./case.js";

export default { title: "Molecules/Flow", component: FlowPart };

export const Flow = story("flow", "flow");
export const Logged = story("flow", "logged");
export const Wraps = story("flow", "wraps");
