import { For, Show } from "@builder.io/mitosis";
import { drawing } from "@tasos/diagram";
import type { DiagramSpec } from "@tasos/diagram";
import TdsLegend from "./Legend.lite";
import TdsLights from "./Lights.lite";
import TdsTags from "./Tags.lite";

export type DiagramProps = {
  /** The drawing, as data: its title, its steps, their lines, and its lanes, frame and caption if it has them. */
  spec: DiagramSpec;
  /** The title's heading, for where the diagram sits in its page. */
  heading?: "h2" | "h3" | "h4";
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * A diagram, drawn from data in one language: who acts is a box's fill, and what joins two steps is a line. With 960px
 * of room it is a board, its boxes placed in lanes with their lines behind them, and a key of the marks it uses. In less,
 * the same steps stack into one column, each with what the board says by its place written out.
 */
export default function TdsDiagram(props: DiagramProps) {
  return (
    <figure
      {...props.attributes}
      class={props.className ? `tds-diagram ${props.className}` : "tds-diagram"}
      data-part="diagram"
      data-drawing={props.spec.name}
    >
      <div class="tds-diagram-window" data-part="diagram-window">
        <div class="tds-title-bar" data-part="title-bar">
          <TdsLights />
          <Show when={props.heading === "h2"}>
            <h2 class="tds-title-bar-title" data-part="title-bar-title">
              {props.spec.title}
            </h2>
          </Show>
          <Show when={!props.heading || props.heading === "h3"}>
            <h3 class="tds-title-bar-title" data-part="title-bar-title">
              {props.spec.title}
            </h3>
          </Show>
          <Show when={props.heading === "h4"}>
            <h4 class="tds-title-bar-title" data-part="title-bar-title">
              {props.spec.title}
            </h4>
          </Show>
        </div>
        <div class="tds-diagram-room">
          <Show when={props.spec.frame}>
            <p class="tds-diagram-frame" data-part="diagram-frame" style={{ "--w": drawing(props.spec).size["--w"] }}>
              {props.spec.frame}
            </p>
          </Show>
          <div
            class="tds-diagram-board"
            data-part="diagram-board"
            data-framed={props.spec.frame ? "" : undefined}
            data-lanes={props.spec.lanes ? "" : undefined}
            style={drawing(props.spec).size}
          >
            <svg
              class="tds-diagram-wires"
              data-part="diagram-wires"
              viewBox={drawing(props.spec).box}
              aria-hidden="true"
              focusable="false"
            >
              <For each={drawing(props.spec).rules}>
                {(rule, i) => (
                  <path key={`rule-${i}`} class="tds-diagram-rule" data-outer={rule.outer ? "" : undefined} d={rule.d} />
                )}
              </For>
              <For each={drawing(props.spec).wires}>
                {(wire, i) => (
                  <g
                    key={`wire-${i}`}
                    data-from={wire.from}
                    data-to={wire.to}
                    data-join={wire.join}
                    data-both={wire.both ? "" : undefined}
                  >
                    <path class={wire.join === "logged" ? "tds-diagram-logged" : "tds-diagram-flow"} d={wire.d} />
                    <For each={wire.heads}>{(head, n) => <path key={`head-${n}`} class="tds-diagram-head" d={head} />}</For>
                  </g>
                )}
              </For>
            </svg>
            <For each={drawing(props.spec).lanes}>
              {(lane, i) => (
                <span key={`lane-${i}`} class="tds-diagram-lane" data-part="diagram-lane" aria-hidden="true" style={lane.at}>
                  {lane.name}
                </span>
              )}
            </For>
            <ol role="list" class="tds-diagram-steps" data-part="diagram-steps">
              <For each={drawing(props.spec).steps}>
                {(step, i) => (
                  <li
                    key={`step-${i}`}
                    class="tds-diagram-step"
                    data-part="diagram-step"
                    data-join={step.join}
                    data-out={step.out}
                    data-both={step.both ? "" : undefined}
                    style={step.place}
                  >
                  <For each={step.before}>
                    {(label, n) => (
                      <div
                        key={`before-${n}`}
                        class="tds-diagram-label"
                        data-part={label.part}
                        data-side={label.side}
                        data-place={label.place}
                        style={label.at}
                      >
                        <Show when={label.word}>
                          <span class="tds-diagram-word">{label.word}</span>
                        </Show>
                        <Show when={label.from}>
                          <span class="tds-diagram-from" data-part="diagram-from">
                            {label.from}
                          </span>
                        </Show>
                        <Show when={label.tools}>
                          <div class="tds-diagram-label-tags">
                            <TdsTags items={label.tools || []} />
                          </div>
                        </Show>
                      </div>
                    )}
                  </For>
                    <Show when={step.both}>
                      <i class="tds-diagram-back" data-part="diagram-back" aria-hidden="true"></i>
                    </Show>
                    <div class="tds-diagram-box" data-part="diagram-box" data-kind={step.kind} data-tone={step.tone}>
                      <i class="tds-diagram-tip" aria-hidden="true"></i>
                      <div class="tds-diagram-top" data-tags={drawing(props.spec).tags ? "" : undefined}>
                        <span class="tds-diagram-kind" data-part="diagram-kind">
                          {step.word}
                        </span>
                        <Show when={step.tools}>
                          <div class="tds-diagram-tags">
                            <TdsTags items={step.tools || []} />
                          </div>
                          <ul role="list" class="tds-diagram-tools" data-part="diagram-tools">
                            <For each={step.tools || []}>
                              {(tool, n) => (
                                <li key={`tool-${n}`} class="tds-diagram-tool">
                                  {tool}
                                </li>
                              )}
                            </For>
                          </ul>
                        </Show>
                      </div>
                      <strong class="tds-diagram-name" data-part="diagram-name">
                        {step.name}
                      </strong>
                      <For each={step.subs}>
                        {(sub, n) => (
                          <span
                            key={`sub-${n}`}
                            class="tds-diagram-sub"
                            data-part="diagram-sub"
                            aria-hidden={step.detail ? "true" : undefined}
                          >
                            {sub}
                          </span>
                        )}
                      </For>
                      <Show when={step.detail}>
                        <span class="tds-diagram-detail" data-part="diagram-detail">
                          {step.detail}
                        </span>
                      </Show>
                      <For each={step.inside}>
                    {(label, n) => (
                      <div
                        key={`inside-${n}`}
                        class="tds-diagram-label"
                        data-part={label.part}
                        data-side={label.side}
                        data-place={label.place}
                        style={label.at}
                      >
                        <Show when={label.word}>
                          <span class="tds-diagram-word">{label.word}</span>
                        </Show>
                        <Show when={label.from}>
                          <span class="tds-diagram-from" data-part="diagram-from">
                            {label.from}
                          </span>
                        </Show>
                        <Show when={label.tools}>
                          <div class="tds-diagram-label-tags">
                            <TdsTags items={label.tools || []} />
                          </div>
                        </Show>
                      </div>
                    )}
                  </For>
                    </div>
                  </li>
                )}
              </For>
            </ol>
          </div>
        </div>
      </div>
      <div class="tds-diagram-key" data-part="diagram-key">
        <TdsLegend items={drawing(props.spec).key} />
      </div>
      <Show when={props.spec.caption}>
        <p class="tds-diagram-caption" data-part="diagram-caption">
          {props.spec.caption}
        </p>
      </Show>
    </figure>
  );
}
