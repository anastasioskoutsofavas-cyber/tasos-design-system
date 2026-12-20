// Glyph: every case, hand-built in Astro.
import Glyph from "@tasos/astro/Glyph.astro";
import { story } from "./case.js";

export default { title: "Atoms/Glyph", component: Glyph };

export const Message = story("glyph", "message");
export const Status = story("glyph", "status");
export const Prompt = story("glyph", "prompt");
export const Result = story("glyph", "result");
export const Done = story("glyph", "done");
export const Fail = story("glyph", "fail");
export const MessageDark = story("glyph", "message-dark");
