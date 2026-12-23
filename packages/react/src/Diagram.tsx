import {
  KIND_WORDS,
  hasTags,
  joins,
  keyOf,
  labelPlace,
  layout,
  leads,
  notes,
  route,
  some,
  subLines,
  tone,
  type DiagramSpec,
  type Layout,
  type Note,
} from "@tasos/diagram";
import type { ComponentProps, CSSProperties } from "react";
import { cx } from "./cx.js";
import s from "./Diagram.module.css";
import { Legend } from "./Legend.js";
import { Tags } from "./Tags.js";
import { TitleBar } from "./TitleBar.js";

export type DiagramProps = {
  /** The drawing, as data: its title, its steps, their lines, and its lanes, frame and caption if it has them. */
  spec: DiagramSpec;
  /** The title's heading, for where the diagram sits in its page. */
  heading?: "h2" | "h3" | "h4";
  className?: string;
} & Omit<ComponentProps<"figure">, "children" | "className">;

const vars = (v: Record<string, string>) => v as CSSProperties;
const px = (n: number) => `${n}px`;

/** A line's words: beside its line on a board; above its step, or as the step's last row, when the steps stack. */
function Label({ spec, note, step, L }: { spec: DiagramSpec; note: Note; step: number; L: Layout }) {
  const { line, place } = note;
  const end = leads(spec, line, place);
  const tools = some(line.tools);
  const at = labelPlace(spec, line, step, L);
  const style = at && {
    "--ly": px(at.y),
    "--lh": px(at.h),
    ...(at.side === "left" ? { "--lr": px(at.right) } : { "--lx": px(at.x) }),
  };
  return (
    <div
      className={s.label}
      data-part={line.label ? "diagram-label" : "diagram-note"}
      data-side={at?.side}
      data-place={place}
      style={style && vars(style)}
    >
      {line.label && <span className={s.word}>{line.label}</span>}
      {end && (
        <span className={s.from} data-part="diagram-from">
          {`${line.label ? ", " : ""}${end}`}
        </span>
      )}
      {tools && (
        <div className={s.labelTags}>
          <Tags items={tools} />
        </div>
      )}
    </div>
  );
}

/**
 * A diagram, drawn from data in one language: who acts is a box's fill, and what joins two steps is a line. With 960px
 * of room it is a board, its boxes placed in lanes with their lines behind them, and a key of the marks it uses. In
 * less, the same steps stack into one column, each with what the board says by its place written out.
 */
export function Diagram({ spec, heading = "h3", className, ...rest }: DiagramProps) {
  const L = layout(spec);
  const join = joins(spec);
  const owned = notes(spec);
  const tags = hasTags(spec);
  const { steps, lines } = spec;
  const rules = spec.lanes ? [0, ...L.lanes.map((l) => l.y + l.h)] : [];
  const labels = (step: number, place: Note["place"]) =>
    owned[step].filter((n) => n.place === place).map((n, k) => <Label key={k} spec={spec} note={n} step={step} L={L} />);
  return (
    <figure {...rest} className={cx(s.diagram, className)} data-part="diagram" data-drawing={spec.name}>
      <div className={s.window} data-part="diagram-window">
        <TitleBar as={heading}>{spec.title}</TitleBar>
        <div className={s.room}>
          {spec.frame && (
            <p className={s.frame} data-part="diagram-frame" style={vars({ "--w": px(L.width) })}>
              {spec.frame}
            </p>
          )}
          <div
            className={s.board}
            data-part="diagram-board"
            data-framed={spec.frame ? "" : undefined}
            data-lanes={spec.lanes ? "" : undefined}
            style={vars({ "--w": px(L.width), "--h": px(L.height) })}
          >
            <svg
              className={s.wires}
              data-part="diagram-wires"
              viewBox={`0 0 ${L.width} ${L.height}`}
              aria-hidden="true"
              focusable="false"
            >
              {rules.map((y, i) => (
                <path
                  key={i}
                  className={s.rule}
                  data-outer={i === 0 || i === rules.length - 1 ? "" : undefined}
                  d={`M0 ${y}H${L.width}`}
                />
              ))}
              {spec.lanes && <path className={s.rule} data-outer="" d={`M${L.label} 0V${L.height}`} />}
              {lines.map((l, i) => {
                const r = route(spec, l, L);
                return (
                  <g key={i} data-from={l.from} data-to={l.to} data-join={l.kind ?? "flow"} data-both={l.both ? "" : undefined}>
                    <path className={l.kind === "logged" ? s.logged : s.flow} d={r.d} />
                    {r.heads.map((h, k) => (
                      <path key={k} className={s.head} d={h} />
                    ))}
                  </g>
                );
              })}
            </svg>
            {spec.lanes?.map((lane, i) => (
              <span
                key={i}
                className={s.lane}
                data-part="diagram-lane"
                aria-hidden="true"
                style={vars({ "--y": px(L.lanes[i].y), "--lh": px(L.lanes[i].h) })}
              >
                {lane}
              </span>
            ))}
            <ol role="list" className={s.steps} data-part="diagram-steps">
              {steps.map((st, i) => {
                const b = L.boxes[i];
                const tools = some(st.tools);
                const both = lines.some((l) => l.from === i - 1 && l.to === i && l.both);
                return (
                  <li
                    key={i}
                    className={s.step}
                    data-part="diagram-step"
                    data-join={join[i]}
                    data-out={join[i + 1]}
                    data-both={both ? "" : undefined}
                    style={vars({ "--x": px(b.x), "--y": px(b.y), "--bw": px(b.w), "--bh": px(b.h) })}
                  >
                    {labels(i, "join")}
                    {both && <i className={s.back} data-part="diagram-back" aria-hidden="true" />}
                    <div className={s.box} data-part="diagram-box" data-kind={st.kind} data-tone={tone(st)}>
                      <i className={s.tip} aria-hidden="true" />
                      <div className={s.top} data-tags={tags ? "" : undefined}>
                        <span className={s.kind} data-part="diagram-kind">
                          {st.as ?? KIND_WORDS[st.kind]}
                        </span>
                        {tools && (
                          <>
                            <div className={s.tags}>
                              <Tags items={tools} />
                            </div>
                            <ul role="list" className={s.tools} data-part="diagram-tools">
                              {tools.map((tool, k) => (
                                <li key={k} className={s.tool}>
                                  {tool}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                      <strong className={s.name} data-part="diagram-name">
                        {st.name}
                      </strong>
                      {subLines(st).map((line, k) => (
                        <span key={k} className={s.sub} data-part="diagram-sub" aria-hidden={st.detail ? "true" : undefined}>
                          {line}
                        </span>
                      ))}
                      {st.detail && (
                        <span className={s.detail} data-part="diagram-detail">
                          {st.detail}
                        </span>
                      )}
                      {labels(i, "into")}
                      {labels(i, "out")}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
      <div className={s.key} data-part="diagram-key">
        <Legend items={keyOf(spec)} />
      </div>
      {spec.caption && (
        <p className={s.caption} data-part="diagram-caption">
          {spec.caption}
        </p>
      )}
    </figure>
  );
}
