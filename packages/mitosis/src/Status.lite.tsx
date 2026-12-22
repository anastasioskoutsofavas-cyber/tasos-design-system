import { Show, Slot, onMount, onUnMount, onUpdate, useRef, useStore } from "@builder.io/mitosis";
import { startSpinner } from "@tasos/behaviour";
import { tokens, toneVar } from "@tasos/tokens";
import type { Tone } from "@tasos/tokens";

export type StatusProps = {
  /** Whether the star spins and a light sweeps across the word, as Claude Code's does while it works. */
  spin?: boolean;
  /** The star's and the word's colour; the action colour by default. */
  tone?: Tone;
  /** A note after the word, in the grey and in brackets: what to press, how long. */
  note?: string;
  /** The `note` slot is filled, instead of words. Angular can't tell whether the slot is filled: say so there. */
  slotNote?: unknown;
  className?: string;
  /** The word: what is happening. */
  children?: unknown;
};

/**
 * ✶ A status, as Claude Code draws one: the star and its word in a colour, a note after it in the grey. Spinning, the
 * star turns and a light sweeps across the word; under reduced motion both hold still. The star is drawn, not read.
 */
export default function TdsStatus(props: StatusProps) {
  const star = useRef<HTMLElement>(null);
  const state = useStore({
    drawn: false,
    stop: null as null | (() => void),
    /** Spins the star, or puts it back. The star is written straight to its element, once every frame. */
    turn() {
      if (!state.drawn) return;
      state.stop?.();
      state.stop = null;
      star.textContent = tokens.claude.glyph.status;
      if (!props.spin) return;
      state.stop = startSpinner({
        frames: tokens.claude.spinner.frames,
        interval: tokens.claude.spinner.interval,
        from: tokens.claude.glyph.status,
        onFrame: (frame: string) => {
          star.textContent = frame;
        },
      });
    },
  });
  onMount(() => {
    state.drawn = true;
    state.turn();
  });
  onUpdate(() => {
    state.turn();
  }, [props.spin]);
  onUnMount(() => {
    state.drawn = false;
    state.stop?.();
  });
  return (
    <p
      class={props.className ? `tds-status ${props.className}` : "tds-status"}
      data-part="status"
      data-spin={props.spin ? "" : undefined}
      style={{ "--tone": props.tone ? toneVar(props.tone) : "inherit" }}
    >
      <span ref={star} class="tds-status-glyph" data-part="status-glyph" aria-hidden="true">
        {tokens.claude.glyph.status}
      </span>
      <span class="tds-status-word" data-part="status-word">
        {props.children}
      </span>
      <Show when={props.note || props.slotNote}>
        <span class="tds-status-note" data-part="status-note">
          {" " + "("}
          {props.note}
          <Slot name="note" />
          {")" + ""}
        </span>
      </Show>
    </p>
  );
}
