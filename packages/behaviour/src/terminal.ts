import { tokens, type Tone } from "@tasos/tokens";

/** One question and its reply. Until there is one, the turn thinks, showing its `word`. */
export type Turn<R> = { id: number; question: string; word?: string; reply?: R };

/**
 * What a line comes to: a reply, now or later, or null for a line that only did something, which draws no turn. It is
 * called as the line is sent, while the visitor's key press still counts, so it may open a tab.
 */
export type Ask<R> = (line: string) => R | null | Promise<R | null>;

export type TerminalStore<R> = {
  /** The conversation: the same list until something changes. */
  get(): readonly Turn<R>[];
  /** Calls `listener` after each change, until the function returned is called. */
  subscribe(listener: () => void): () => void;
  /** Asks a line, as if typed. An empty one asks nothing. */
  send(line: string): void;
  /** A turn whose reply is known, or on its way: it thinks for a moment, then answers. Returns its id. */
  think(question: string, reply: R | null | Promise<R | null>, word?: string): number;
  /** A turn already answered. Returns its id. */
  add(question: string, reply: R): number;
  update(id: number, reply: R): void;
  remove(id: number): void;
  clear(): void;
  /**
   * Puts a kept conversation back in place of this one; a turn with no reply would think for ever, so keep those that
   * have one. On a page drawn on a server, restore once the page is mounted.
   */
  restore(turns: readonly Turn<R>[]): void;
};

/** A reply as plain data: its words, the colour of its dot, and its links, each on a line of its own. */
export type TerminalReply = {
  text: string;
  tone?: Tone;
  links?: readonly { label: string; href: string }[];
};

/**
 * A terminal's conversation. `ask` answers a line; `word` names each turn's thinking; `lost` is the reply when an
 * answer fails; `think` is how long a turn thinks at the least, in ms, measured from the asking.
 */
export function createTerminal<R>({
  ask,
  lost,
  word = () => "Thinking",
  think: pause = tokens.claude.think,
  turns: started = [],
  random = Math.random,
}: {
  ask: Ask<R>;
  lost: R;
  word?: () => string;
  think?: { min: number; max: number };
  turns?: readonly Turn<R>[];
  random?: () => number;
}): TerminalStore<R> {
  let turns = started;
  const listeners = new Set<() => void>();
  let lastId = 0;

  function set(next: readonly Turn<R>[]) {
    turns = next;
    for (const listener of [...listeners]) listener();
  }

  /** A new turn's id: the moment it is asked, and later than every one there is, so none ever repeats. */
  function nextId() {
    lastId = Math.max(Date.now(), lastId + 1, ...turns.map((t) => t.id + 1));
    return lastId;
  }

  const update = (id: number, reply: R) => {
    if (turns.some((t) => t.id === id)) set(turns.map((t) => (t.id === id ? { ...t, reply } : t)));
  };
  const remove = (id: number) => {
    if (turns.some((t) => t.id === id)) set(turns.filter((t) => t.id !== id));
  };

  function think(question: string, reply: R | null | Promise<R | null>, says = word()): number {
    const id = nextId();
    const until = Date.now() + pause.min + random() * (pause.max - pause.min);
    set([...turns, { id, question, word: says }]);
    void Promise.resolve(reply)
      .catch(() => lost)
      .then((r) => {
        // Nothing at all, as untyped code may answer, is null too.
        if (r === null || r === undefined) return remove(id);
        const left = until - Date.now();
        if (left > 0) setTimeout(() => update(id, r), left);
        else update(id, r);
      });
    return id;
  }

  return {
    get: () => turns,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    send(line) {
      const question = line.trim();
      if (!question) return;
      let reply: ReturnType<Ask<R>>;
      try {
        reply = ask(question);
      } catch {
        reply = lost;
      }
      if (reply !== null && reply !== undefined) think(question, reply);
    },
    think,
    add(question, reply) {
      const id = nextId();
      set([...turns, { id, question, reply }]);
      return id;
    },
    update,
    remove,
    clear() {
      if (turns.length) set([]);
    },
    restore: (kept) => set(kept),
  };
}

/** What a prompt remembers while it is away from the page: what it was sent, what was being typed, and what it rests on. */
export type PromptMemory = { sent: string[]; draft: string; rested: string | null; words: readonly string[] | null };
export const promptMemory = (): PromptMemory => ({ sent: [], draft: "", rested: null, words: null });

export type PromptOptions = {
  send: (line: string) => void;
  /** Typed in the empty field, one after another, while nobody is in it. Asked for once, as they are first needed. */
  suggestions?: readonly string[] | (() => readonly string[]);
  /** Told the letters typed so far, and null once the field is in use. */
  suggest?: (typed: string | null) => void;
  /** Whether ↑ and ↓ bring back what was sent before. */
  history?: boolean;
  memory?: PromptMemory;
  /**
   * Given what answers a key pressed in the field, for a page whose own handlers run after the form's, as React's do:
   * call it once they have run, as a listener on the window does. Unset, the form listens for the keys itself.
   */
  keys?: (press: (e: KeyboardEvent) => void) => void;
};

const PROMPT = Symbol.for("tasos.prompt");

/**
 * Makes a form with a text area answer as Claude Code's prompt does. Enter sends, Shift+Enter is a new line, and the
 * Enter that ends an input method's words does neither. The field empties as it sends, and grows with what is typed.
 * While it is empty and nobody is in it, it is told what to show as its suggestion.
 *
 * With `history`, ↑ in an empty field, at its very start or on a line it brought back gives the line before, and ↓
 * the one after, then what was being typed. Anywhere else the arrows move the caret, as they always do.
 *
 * A key the page's own handler has taken, with `preventDefault()`, is the page's: it does none of this.
 */
export function attachPrompt(form: HTMLFormElement, options: PromptOptions): () => void {
  const marked = form as HTMLFormElement & { [PROMPT]?: () => void };
  const already = marked[PROMPT];
  if (already) return already;
  const field = form.querySelector("textarea");
  if (!field) return () => {};
  const { send, suggest, history = false, memory = promptMemory() } = options;
  const off = new AbortController();
  const on = { signal: off.signal };
  // Where ↑ and ↓ have got to among the lines sent: past the last one, in what is being typed.
  let at = memory.sent.length;
  let draft = "";
  let stop: (() => void) | null = null;

  /** The suggestion shows while the field is empty and nobody is in it. */
  function settle() {
    const idle = document.activeElement !== field && field!.value === "";
    if (!idle) {
      stop?.();
      stop = null;
      suggest?.(null);
    } else if (!stop && suggest && options.suggestions) {
      const { suggestions } = options;
      memory.words ??= typeof suggestions === "function" ? suggestions() : suggestions;
      stop = typeSuggestions(memory.words, suggest, memory);
    }
  }

  function put(value: string) {
    field!.value = value;
    field!.setSelectionRange(value.length, value.length);
    growField(field!);
    settle();
  }

  /**
   * A prompt out of view, as it is after a long answer (followLog), comes back whole, with the terminal's last line under
   * it: a browser brings back only the caret's line. One in view stays where it is.
   */
  function show() {
    const view = scrollerOf(form);
    if (!view) return;
    const { top, bottom } = view.getBoundingClientRect();
    const box = form.getBoundingClientRect();
    if (box.top >= top && box.bottom <= bottom) return;
    const end = (form.closest('[data-part="terminal"]') ?? form).getBoundingClientRect().bottom;
    view.scrollTop += end - bottom + (parseFloat(getComputedStyle(view).paddingBottom) || 0);
  }

  const press = (e: KeyboardEvent) => {
    // WebKit sends the Enter that commits an input method's words after the composition has ended, with key code 229.
    // Its first place, not its target: heard from outside a shadow root, that is the root's own element.
    if (e.composedPath()[0] !== field || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
      return;
    }
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!history || !step || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
    const { sent } = memory;
    const brought = at < sent.length && field.value === sent[at];
    const first = field.selectionStart === 0 && field.selectionEnd === 0;
    if (step < 0 ? at === 0 || !(brought || first) : !brought) return;
    e.preventDefault();
    if (!brought) {
      draft = field.value;
      at = sent.length;
    }
    at += step;
    put(at < sent.length ? sent[at] : draft);
    show();
  };
  // On the form, not the field: whatever the page has on the field hears a key first, in whichever order they came.
  if (options.keys) options.keys(press);
  else form.addEventListener("keydown", press, on);
  form.addEventListener(
    "submit",
    (e) => {
      e.preventDefault();
      const line = field.value;
      if (!line.trim()) return;
      if (memory.sent.at(-1) !== line) memory.sent.push(line);
      at = memory.sent.length;
      draft = "";
      put("");
      send(line);
    },
    on,
  );
  field.addEventListener("input", () => (growField(field), settle(), show()), on);
  field.addEventListener("focus", settle, on);
  field.addEventListener("blur", settle, on);
  if (memory.draft && !field.value) field.value = memory.draft;
  growField(field);
  settle();

  const detach = () => {
    memory.draft = field.value;
    stop?.();
    off.abort();
    if (marked[PROMPT] === detach) delete marked[PROMPT];
  };
  marked[PROMPT] = detach;
  return detach;
}

/**
 * Types each word once, a letter at a time, and rests on the last; one that has rested stays as it is. Under reduced
 * motion it shows the first, still. Returns the stop.
 */
export function typeSuggestions(
  words: readonly string[],
  show: (typed: string) => void,
  memory: { rested: string | null } = { rested: null },
): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const { type, hold } = tokens.terminal.typing;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches ? (words[0] ?? "") : memory.rested;
  let i = 0;
  let n = 0;
  const step = () => {
    if (still !== null || !words.length) return show(still ?? "");
    const word = words[i];
    if (n > word.length) {
      i++;
      n = 0;
      show("");
      timer = setTimeout(step, type * 4);
      return;
    }
    show(word.slice(0, n++));
    if (n <= word.length) timer = setTimeout(step, type);
    else if (i === words.length - 1) memory.rested = word;
    else timer = setTimeout(step, hold);
  };
  timer = setTimeout(step, 0);
  return () => clearTimeout(timer);
}

/**
 * Gives a text area the height of what is typed in it, up to its most. On a touch screen it is drawn smaller than it
 * is set, so typing doesn't zoom the page: its place then takes the height it is drawn at.
 */
export function growField(field: HTMLTextAreaElement): void {
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight}px`;
  const drawn = field.getBoundingClientRect().height;
  if (field.parentElement) field.parentElement.style.height = drawn < field.offsetHeight - 0.5 ? `${drawn}px` : "";
}

/** The element a log scrolls in: the nearest one round it that scrolls, if any but the page does. */
function scrollerOf(part: HTMLElement): HTMLElement | null {
  for (let el = part.parentElement; el && el !== document.body; el = el.parentElement)
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return null;
}

/**
 * Keeps the end of a terminal in view as its log grows, as Terminal does, but never past the last turn's first line: an
 * answer, or a page printed there, that doesn't fit with the prompt under it shows from its question on, and the prompt
 * is a scroll or a typed letter away (attachPrompt). A spinner turning moves nothing.
 */
export function followLog(log: HTMLElement): () => void {
  const seen = new MutationObserver((changes) => {
    const element = (node: Node) => (node instanceof Element ? node : node.parentElement);
    if (changes.every((c) => element(c.target)?.closest('[data-part="status"]'))) return;
    const view = scrollerOf(log);
    if (!view) return;
    const end = view.scrollHeight - view.clientHeight;
    const last = log.lastElementChild;
    const pad = parseFloat(getComputedStyle(view).paddingTop) || 0;
    const top = last ? view.scrollTop + last.getBoundingClientRect().top - view.getBoundingClientRect().top - pad : end;
    view.scrollTop = Math.min(end, top);
  });
  seen.observe(log, { childList: true, subtree: true });
  return () => seen.disconnect();
}
