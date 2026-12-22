// What the type check holds the Terminal's props to: a page draws its own replies wherever the system's can't. Never run.
import type { TerminalReply, TerminalStore } from "@tasos/behaviour";
import { Terminal } from "@tasos/react";

declare const plain: TerminalStore<TerminalReply>;
declare const more: TerminalStore<TerminalReply & { id: string }>;
declare const mixed: TerminalStore<TerminalReply | "print">;
declare const anything: TerminalStore<unknown>;

export const drawn = [
  <Terminal key="1" store={plain} />,
  <Terminal key="2" store={more} />,
  <Terminal key="3" store={mixed} drawReply={(r) => (r === "print" ? "a page" : r.text)} />,
  // @ts-expect-error -- "print" isn't a reply the system can draw
  <Terminal key="4" store={mixed} />,
  // @ts-expect-error -- nor is anything at all
  <Terminal key="5" store={anything} />,
];
