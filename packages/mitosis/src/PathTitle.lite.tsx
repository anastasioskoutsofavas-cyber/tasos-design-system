import { onMount, onUnMount, onUpdate, useRef, useStore } from "@builder.io/mitosis";
import { watchReading } from "@tasos/behaviour";

export type PathTitleProps = {
  /** Where you are, as a shell names its folder: "~/notes". */
  path: string;
  /** A page read through: once you scroll, the title says the pager and how far you've read. */
  reading?: boolean;
  /** What runs in the folder when you aren't reading. */
  shell?: string;
  /** What you read with. */
  pager?: string;
  className?: string;
};

/**
 * A window's title as a terminal gives it: the path, then what runs there. That is the shell ("~/notes — zsh"), or on a
 * page read through (`reading`), once you scroll, the pager and how far you've read, as less says it: "~/notes — less —
 * 42%", and "(END)" at the end. On a narrow bar the path gives way, cut short; what runs after it shows whole. It is a
 * title, so it is never read aloud: the changing number would only be noise.
 */
export default function TdsPathTitle(props: PathTitleProps) {
  const title = useRef<HTMLElement>(null);
  const status = useRef<HTMLElement>(null);
  const state = useStore({
    drawn: false,
    stop: null as null | (() => void),
    /** Says the shell, or how far you've read. It is written straight to its element, as you scroll. */
    say(now: string | null) {
      status.textContent = now ? ` — ${props.pager || "less"} — ${now}` : ` — ${props.shell || "zsh"}`;
    },
    /** Starts reading a page from its own top, or stops. */
    follow() {
      if (!state.drawn) return;
      state.stop?.();
      state.stop = null;
      state.say(null);
      if (props.reading) state.stop = watchReading(title, (now: string | null) => state.say(now));
    },
  });
  onMount(() => {
    state.drawn = true;
    state.follow();
  });
  onUpdate(() => {
    state.follow();
  }, [props.reading, props.path, props.shell, props.pager]);
  onUnMount(() => {
    state.drawn = false;
    state.stop?.();
  });
  return (
    <span
      ref={title}
      class={props.className ? `tds-path-title ${props.className}` : "tds-path-title"}
      aria-hidden="true"
      data-part="path-title"
    >
      <span class="tds-path-title-path" data-part="path-title-path">
        {props.path}
      </span>
      <span ref={status} class="tds-path-title-status" data-part="path-title-status">
        {" — " + (props.shell || "zsh")}
      </span>
    </span>
  );
}
