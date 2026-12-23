import { tokens, toneVar } from "@tasos/tokens";
import { linkOf } from "./printout.js";
import { startSpinner } from "./spinner.js";
import { attachPrompt, createTerminal, followLog, type TerminalReply, type TerminalStore, type Turn } from "./terminal.js";

const DRAWN = Symbol.for("tasos.terminal");
type Drawn = { store: TerminalStore<TerminalReply>; stop: () => void };

/** What `tds:ask` carries: the line, and the way to answer it, now or later, called while the event is heard. */
export type AskDetail = { line: string; reply: (reply: TerminalReply | null | Promise<TerminalReply | null>) => void };

const part = <E extends Element = HTMLElement>(root: ParentNode, name: string) => root.querySelector<E>(`[data-part="${name}"]`);

/**
 * Runs a terminal a server drew. A line sent is told to the page as `tds:ask`, a bubbling event whose listener answers
 * with `detail.reply(…)`; a line nobody answers draws nothing. New turns are copies of the page's own templates, so
 * they hold the system's real parts, and everything asked and answered is put in them as text, never as HTML. A
 * terminal is run once: asking again returns the same.
 */
export function drawTerminal(root: HTMLElement): Drawn {
  const marked = root as HTMLElement & { [DRAWN]?: Drawn };
  const already = marked[DRAWN];
  if (already) return already;
  const log = part(root, "terminal-log")!;
  const form = part<HTMLFormElement>(root, "input-box");
  const suggestion = form && part(form, "input-box-suggestion");
  const typed = form?.querySelector<HTMLElement>("[data-typed]");
  const given = <T>(name: string, otherwise: T): T => (root.dataset[name] ? (JSON.parse(root.dataset[name]) as T) : otherwise);
  const words = given<readonly string[]>("words", ["Thinking"]);
  let next = Math.floor(Math.random() * words.length);

  const store = createTerminal<TerminalReply>({
    ask(line) {
      let answer: ReturnType<Parameters<typeof createTerminal<TerminalReply>>[0]["ask"]> = null;
      const detail: AskDetail = { line, reply: (r) => void (answer = r) };
      root.dispatchEvent(new CustomEvent("tds:ask", { bubbles: true, detail }));
      return answer;
    },
    lost: { text: root.dataset.lost ?? "" },
    word: () => words[next++ % words.length],
    turns: given<readonly Turn<TerminalReply>[]>("turns", []),
  });

  /** A copy of one of the page's templates. */
  const copy = (name: string) =>
    (root.querySelector<HTMLTemplateElement>(`:scope > template[data-draws="${name}"]`)!.content.cloneNode(true) as DocumentFragment)
      .firstElementChild as HTMLElement;

  const shown = new Map<number, { el: HTMLElement; turn: Turn<TerminalReply>; stop?: () => void }>();

  /** Its star turns while it thinks, until the function returned is called. */
  function spin(status: HTMLElement | null) {
    const glyph = status && part(status, "status-glyph");
    if (!glyph) return undefined;
    const { frames, interval } = tokens.claude.spinner;
    return startSpinner({ frames, interval, from: tokens.claude.glyph.status, onFrame: (f) => (glyph.textContent = f) });
  }

  function answer({ text, tone, links = [] }: TerminalReply): HTMLElement[] {
    const message = copy("message");
    message.querySelector("p")!.textContent = text;
    if (tone) message.style.setProperty("--tone", toneVar(tone));
    return [
      message,
      ...links.map((l) => {
        const result = copy("link");
        const a = result.querySelector("a")!;
        const { attributes, newTab } = linkOf(l);
        for (const [name, value] of Object.entries(attributes)) a.setAttribute(name, value === true ? "" : value);
        const note = a.querySelector("span")!;
        if (!newTab) note.remove();
        a.prepend(l.label);
        return result;
      }),
    ];
  }

  function draw() {
    const turns = store.get();
    const kept = new Set(turns.map((t) => t.id));
    for (const [id, { el, stop }] of shown) {
      if (kept.has(id)) continue;
      stop?.();
      el.remove();
      shown.delete(id);
    }
    for (const turn of turns) {
      const was = shown.get(turn.id);
      if (was?.turn === turn) continue;
      const el = was?.el ?? copy("turn");
      const asked = part(el, "terminal-asked");
      if (!was && asked) {
        if (turn.question) asked.textContent = turn.question;
        else asked.remove();
      }
      was?.stop?.();
      // What it asked stays as it is, so a screen reader hears the answer alone.
      for (const child of [...el.children]) if (child !== asked) child.remove();
      let stop: (() => void) | undefined;
      if (turn.reply) el.append(...answer(turn.reply));
      else if (turn.word) {
        const status = copy("thinking");
        part(status, "status-word")!.textContent = `${turn.word}…`;
        el.append(status);
        stop = spin(status);
      }
      shown.set(turn.id, { el, turn, stop });
      if (!was) log.append(el);
    }
    // In the conversation's order: only a turn out of its place is moved, so a screen reader hears no other again.
    let before: HTMLElement | undefined;
    for (const { id } of turns) {
      const { el } = shown.get(id)!;
      if (before && before.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) before.after(el);
      before = el;
    }
  }

  // The turns the server drew are the first of the store's, in order; one still thinking gets its star turning.
  store.get().forEach((turn, i) => {
    const el = log.children[i];
    if (el instanceof HTMLElement) shown.set(turn.id, { el, turn, stop: turn.reply ? undefined : spin(part(el, "status")) });
  });
  const unfollow = followLog(log);
  const unsubscribe = store.subscribe(draw);
  const detach = form
    ? attachPrompt(form, {
        send: (line) => store.send(line),
        suggestions: given<readonly string[]>("suggestions", []),
        suggest(letters) {
          if (!suggestion || !typed) return;
          suggestion.hidden = letters === null;
          typed.textContent = letters ?? "";
        },
        history: root.dataset.history !== undefined,
      })
    : undefined;
  const drawn: Drawn = {
    store,
    stop() {
      detach?.();
      unsubscribe();
      unfollow();
      for (const { stop } of shown.values()) stop?.();
      delete marked[DRAWN];
    },
  };
  marked[DRAWN] = drawn;
  return drawn;
}
