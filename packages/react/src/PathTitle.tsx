"use client";

import { watchReading } from "@tasos/behaviour";
import { useEffect, useRef, useState } from "react";
import { cx } from "./cx.js";
import s from "./PathTitle.module.css";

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
 * A window's title as a terminal gives it: the path, then what runs there. That is the shell ("~/notes — zsh"), or
 * on a page read through (`reading`), once you scroll, the pager and how far you've read, as less says it: "~/notes —
 * less — 42%", and "(END)" at the end. On a narrow bar the path gives way, cut short; what runs after it shows whole.
 * It is a title, so it is never read aloud: the changing number would only be noise.
 */
export function PathTitle({ path, reading = false, shell = "zsh", pager = "less", className }: PathTitleProps) {
  const title = useRef<HTMLSpanElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  // A new page (path) is read from its own top.
  useEffect(() => {
    const own = title.current;
    if (!reading || !own) return;
    const stop = watchReading(own, setStatus);
    return () => {
      stop();
      setStatus(null);
    };
  }, [reading, path]);
  return (
    <span ref={title} className={cx(s.title, className)} aria-hidden="true" data-part="path-title">
      <span className={s.path} data-part="path-title-path">
        {path}
      </span>
      <span className={s.status} data-part="path-title-status">
        {reading && status ? ` — ${pager} — ${status}` : ` — ${shell}`}
      </span>
    </span>
  );
}
