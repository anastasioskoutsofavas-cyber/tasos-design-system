"use client";

import { createWindow, type Edge, type Size, type WindowMode, type WindowStore } from "@tasos/behaviour";
import { useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./Window.module.css";

const EDGES: readonly Edge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

export type WindowProps = Omit<ComponentProps<"div">, "title" | "hidden" | "style"> & {
  /** The window's state, made with `createWindow`, for a page that moves, saves or restores it. One of its own if not. */
  store?: WindowStore;
  /** How a window with no store of its own starts. */
  mode?: WindowMode;
  /** Its size to begin with, in whole characters and lines. */
  size?: Size;
  /** The bar's title. Words give way with an ellipsis; elements are laid out in a row, as they are. Not read out. */
  title: ReactNode;
  /** What sits in the bar's far corner. */
  end?: ReactNode;
  /** The tab's icon, 32px square. */
  tab?: ReactNode;
  /** The tab's words. */
  tabTitle: string;
  /** The tab's name, as screen readers hear it. */
  tabLabel?: string;
  /** A class of your own for the tab. */
  tabClassName?: string;
  /** The bottom corner it starts in. */
  corner?: "left" | "right";
  /** Whether a phone starts it as a window or in its tab. */
  phoneStart?: "window" | "tab";
  /** What the window holds. */
  children?: ReactNode;
};

/**
 * A window over the page, as macOS draws one. It drags by its bar and resizes from any edge or corner, to whole
 * character cells. Its lights work as a Mac's do: green fills the screen (green again, or Esc, puts it back), yellow
 * folds it up under its bar, and red closes it into a tab at the bottom of the screen, which opens it again.
 */
export function Window({
  store: given,
  mode: startsIn,
  size: startsAs,
  title,
  end,
  tab,
  tabTitle,
  tabLabel = `Open ${tabTitle}`,
  tabClassName,
  corner = "left",
  phoneStart = "window",
  className,
  children,
  ref,
  ...rest
}: WindowProps) {
  const [own] = useState(() => given ?? createWindow({ mode: startsIn, size: startsAs }));
  const store = given ?? own;
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  const { mode, box, size, moving, folding, started } = state;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => root.current!, []);
  useEffect(() => store.attach(root.current!, button.current), [store]);
  useEffect(() => store.drawn(), [store, state]);

  const start = !started && phoneStart === "tab" && mode !== "closed" ? "tab" : undefined;
  const put: CSSProperties = box && mode !== "zoomed" ? { left: box.left, top: box.top, right: "auto", bottom: "auto" } : {};
  return (
    <>
      <div
        {...rest}
        ref={root}
        className={cx(s.window, className)}
        style={{ "--cols": size.cols, "--rows": size.rows, ...put } as CSSProperties}
        data-part="window"
        data-mode={mode}
        data-corner={corner}
        data-start={start}
        data-anim={folding ? "" : undefined}
        data-moving={moving ? "" : undefined}
        data-placed={box && mode !== "zoomed" ? "" : undefined}
        hidden={mode === "closed"}
      >
        <div className={s.bar} data-part="window-bar">
          <span className={s.lights}>
            <button type="button" className={s.light} data-part="window-light" data-light="close" aria-label="Close" />
            <button
              type="button"
              className={s.light}
              data-part="window-light"
              data-light="minimise"
              aria-label={mode === "folded" ? "Unfold" : "Minimise"}
            />
            <button
              type="button"
              className={s.light}
              data-part="window-light"
              data-light="zoom"
              aria-label={mode === "zoomed" ? "Exit full screen" : "Full screen"}
            />
          </span>
          {end && <span className={s.end}>{end}</span>}
          <span className={s.title} data-part="window-title" aria-hidden="true">
            {typeof title === "string" ? <span className={s.words}>{title}</span> : title}
          </span>
        </div>
        <div className={s.body} data-part="window-body">
          {children}
        </div>
        {EDGES.map((edge) => (
          <span key={edge} className={s.grip} data-part="window-grip" data-grip={edge} aria-hidden="true" />
        ))}
        <span className={s.cell} data-part="window-cell" aria-hidden="true">
          0000000000
        </span>
      </div>
      <button
        ref={button}
        type="button"
        className={cx(s.tab, tabClassName)}
        data-part="window-tab"
        data-start={start}
        aria-label={tabLabel}
        hidden={mode !== "closed" && !start}
      >
        {tab && <span className={s.icon}>{tab}</span>}
        <span className={s.name} aria-hidden="true">
          {tabTitle}
        </span>
      </button>
    </>
  );
}
