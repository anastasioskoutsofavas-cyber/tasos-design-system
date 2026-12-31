import type { TerminalReply, Turn } from "@tasos/behaviour";
import type { Case, Prop } from "./case.js";

/** A conversation, as a case's prop: plain data all the way down. */
const said = (turns: readonly Turn<TerminalReply>[]) => ({ turns: turns as unknown as Prop });

const suggestions = ["what grows in the shade?", "when is the shed open?"];
const answered: Turn<TerminalReply> = {
  id: 1,
  question: "what grows in the shade?",
  reply: { text: "Ferns, mostly, and the mint nobody planted. The north bed has both, and a bench to look at them from." },
};

/**
 * A terminal: with nothing asked yet, answered, thinking, with links and a coloured dot, a conversation longer than a
 * line, with something else in the prompt's place, and the dark page.
 */
export const terminal: Case[] = [
  {
    name: "empty",
    props: { suggestions },
    slots: { intro: "Ask about the garden, or type help.", status: "~/garden" },
  },
  { name: "answered", props: { ...said([answered]), suggestions } },
  { name: "thinking", props: said([answered, { id: 2, question: "when is the shed open?", word: "Reading" }]) },
  {
    name: "links",
    props: said([
      {
        id: 1,
        question: "where are the plans?",
        reply: {
          text: "On their own page, with the seed list.",
          tone: "green",
          links: [
            { label: "The plans", href: "/plans/" },
            { label: "The seed list", href: "https://example.com/seeds/" },
          ],
        },
      },
    ]),
  },
  {
    name: "long",
    props: said([
      { id: 1, question: "an-unbroken-word-longer-than-the-line-it-is-asked-on-".repeat(2), reply: answered.reply },
      { id: 2, question: "", reply: { text: "Nobody asked this one: it has no question over it." } },
    ]),
  },
  { name: "instead", props: said([answered]), slots: { instead: "Send this to the gardener? (y/n)", status: "~/garden" } },
  { name: "dark", props: { ...said([answered]), suggestions }, theme: "dark" },
];

/** A made-up gardener's answers, for the pages where a terminal is used: each line tries one way an answer can come. */
export function gardener(line: string): TerminalReply | null | Promise<TerminalReply | null> {
  // "80 words" is answered with eighty of them: an answer as tall as a test needs.
  const words = /^(\d+) words$/.exec(line);
  if (words) return { text: Array.from({ length: Number(words[1]) }, (_, i) => `leaf${i + 1}`).join(" ") };
  const later = <T>(ms: number, then: () => T) => new Promise<T>((r) => setTimeout(() => r(then()), ms));
  switch (line) {
    case "nothing":
      return null;
    case "later nothing":
      return later(300, () => null);
    case "slow":
      return later(4000, () => ({ text: "Slowly." }));
    case "broken":
      return Promise.reject(new Error("broken"));
    case "html":
      return { text: "<b data-bad>bold</b>" };
    case "links":
      return { text: "Two.", links: [{ label: "Here", href: "/plans/" }, { label: "Out", href: "https://example.com/" }] };
    default:
      return { text: `You said ${line}.` };
  }
}
