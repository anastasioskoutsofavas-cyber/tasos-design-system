"use client";

import {
  attachPrompt,
  createTerminal,
  followLog,
  linkOf,
  promptMemory,
  type TerminalReply,
  type TerminalStore,
  type Turn,
} from "@tasos/behaviour";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { Cursor } from "./Cursor.js";
import { cx } from "./cx.js";
import { InputBox } from "./InputBox.js";
import { Link } from "./Link.js";
import { Message } from "./Message.js";
import { Result } from "./Result.js";
import { Status } from "./Status.js";
import s from "./Terminal.module.css";
import { TextField } from "./TextField.js";

type Field = Omit<ComponentProps<"textarea">, "className" | "value" | "defaultValue" | "rows">;

export type TerminalProps<R = TerminalReply> = Omit<ComponentProps<"div">, "children"> & {
  /** The conversation, made with `createTerminal`, which answers what is asked. */
  store?: TerminalStore<R>;
  /** The conversation a terminal with no store shows. */
  turns?: readonly Turn<R>[];
  /** What opens the session, over the conversation. */
  intro?: ReactNode;
  /** The conversation's name, as screen readers hear it. */
  logLabel?: string;
  /** What is happening now, at the conversation's end. */
  live?: ReactNode;
  /** The prompt's name, as screen readers hear it. */
  label?: string;
  /** The name of the prompt's field, as screen readers hear it. */
  prompt?: string;
  /** Typed in the empty field, one after another, while nobody is in it. */
  suggestions?: readonly string[] | (() => readonly string[]);
  /** Whether ↑ and ↓ bring back what was sent before. */
  history?: boolean;
  /** Anything else for the field: a ref, a name, its longest length. */
  field?: Field;
  /** A class of your own for the prompt. */
  promptClassName?: string;
  /** Takes the prompt's place, as a question does while it is asked. */
  instead?: ReactNode;
  /** The last line: a StatusLine, usually. */
  status?: ReactNode;
  /** What a screen reader hears after a link that opens a new tab. */
  newTabNote?: string;
  className?: string;
} & ([R] extends [TerminalReply]
    ? {
        /** Draws an answer. It must be given when your answers are more than words, a tone and links. */
        drawReply?: (reply: R, turn: Turn<R>) => ReactNode;
      }
    : { drawReply: (reply: R, turn: Turn<R>) => ReactNode });

/** A reply given as plain data: a message, its links each on a line under it. */
function Reply({ reply: { text, tone, links }, newTabNote }: { reply: TerminalReply; newTabNote: string }) {
  return (
    <>
      <Message tone={tone}>
        <p className={s.reply}>{text}</p>
      </Message>
      {links?.map((l, i) => {
        const { attributes, newTab } = linkOf(l);
        return (
          <Result key={i}>
            <Link {...attributes}>
              {l.label}
              {newTab && <span className={s.read}> {newTabNote}</span>}
            </Link>
          </Result>
        );
      })}
    </>
  );
}

/**
 * A terminal's session, as Claude Code draws one: each question echoed in the grey, the moment it thinks, then the ●
 * answer; under them the prompt, and a status line. Enter sends, and Shift+Enter is a new line.
 */
export function Terminal<R = TerminalReply>({
  store: given,
  turns: startsWith,
  drawReply,
  intro,
  logLabel = "Answers",
  live,
  label = "Command line",
  prompt = "Ask a question",
  suggestions,
  history = false,
  field,
  promptClassName,
  instead,
  status,
  newTabNote = "(opens in a new tab)",
  className,
  ...rest
}: TerminalProps<R>) {
  const [own] = useState(() => given ?? createTerminal<R>({ ask: () => null, lost: undefined as R, turns: startsWith }));
  const store = given ?? own;
  const turns = useSyncExternalStore(store.subscribe, store.get, store.get);
  const [typed, setTyped] = useState<string | null>("");
  const log = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const other = useRef<HTMLDivElement>(null);
  // Whether the visitor was in the prompt, or in what stood in its place, as it was taken away: React lets a ref go
  // while its element is still on the page, with the focus still in it.
  const held = useRef(false);
  const promptRef = useCallback((el: HTMLFormElement | null) => {
    if (!el) held.current = !!form.current?.contains(document.activeElement);
    form.current = el;
  }, []);
  const otherRef = useCallback((el: HTMLDivElement | null) => {
    // Nowhere, they are where the prompt left them; anywhere else on the page, they have gone on.
    if (!el) held.current = !!other.current?.contains(document.activeElement) || (held.current && document.activeElement === document.body);
    other.current = el;
  }, []);
  // What the prompt remembers while something else is in its place.
  const [memory] = useState(promptMemory);
  // The caller's suggestions as they were first given: a new list each time it draws doesn't start the typing again.
  const [words] = useState(() => suggestions);
  const prompting = instead === undefined || instead === null || instead === false;

  useEffect(() => followLog(log.current!), []);
  useEffect(() => {
    if (!prompting || !form.current) return;
    // The focus was lost with what they were in: they carry on typing where they were.
    if (held.current && document.activeElement === document.body) form.current.querySelector("textarea")?.focus({ preventScroll: true });
    held.current = false;
    // On the window, which hears a key after React's root has: the page's own handlers come first. Not through React,
    // which hears nothing while it changes the page, and with a view transition that is long enough to lose an Enter.
    const off = new AbortController();
    const keys = (press: (e: KeyboardEvent) => void) => window.addEventListener("keydown", press, { signal: off.signal });
    const detach = attachPrompt(form.current, { send: store.send, suggestions: words, suggest: setTyped, history, memory, keys });
    return () => {
      off.abort();
      detach();
    };
  }, [prompting, store, words, history, memory]);

  const draw = (reply: R, turn: Turn<R>) =>
    drawReply ? drawReply(reply, turn) : <Reply reply={reply as TerminalReply} newTabNote={newTabNote} />;
  return (
    <div {...rest} className={cx(s.terminal, className)} data-part="terminal">
      {intro && <div data-part="terminal-intro">{intro}</div>}
      <div ref={log} className={s.log} data-part="terminal-log" role="log" aria-live="polite" aria-label={logLabel}>
        {turns.map((turn) => (
          <div key={turn.id} className={s.turn} data-part="terminal-turn">
            {turn.question && (
              <p className={s.asked} data-part="terminal-asked">
                {turn.question}
              </p>
            )}
            {turn.reply !== undefined ? draw(turn.reply, turn) : turn.word && <Status spin>{`${turn.word}…`}</Status>}
          </div>
        ))}
        {live && (
          <div className={s.turn} data-part="terminal-turn">
            {live}
          </div>
        )}
      </div>
      {prompting ? (
        <InputBox
          ref={promptRef}
          className={cx(s.prompt, promptClassName)}
          role="search"
          aria-label={label}
          suggestion={
            typed === null || !words ? undefined : (
              <>
                <span>{typed}</span>
                <Cursor />
              </>
            )
          }
        >
          <TextField
            aria-label={prompt}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="send"
            {...field}
            multiline
            lines={[2, 4]}
            rows={2}
          />
        </InputBox>
      ) : (
        <div ref={otherRef} data-part="terminal-instead">{instead}</div>
      )}
      {status && <div data-part="terminal-status">{status}</div>}
    </div>
  );
}
