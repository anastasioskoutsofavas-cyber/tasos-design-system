import { For, Show, Slot } from "@builder.io/mitosis";
import type { WorkType } from "@tasos/tokens";

export type WorkItemProps = {
  /** Its place in the list, drawn for the eye: a screen reader hears the list's own count. */
  number: number;
  /** Its two letters on a card, in its first type's colour, as an element's on the periodic table. */
  symbol: string;
  /** Where its name leads. */
  href: string;
  /** Its kinds of work: each written out in its colour; the first colours the symbol. */
  types: readonly WorkType[];
  /** What was done, after the types: a row shows it, a card has no room for it. */
  did?: string;
  /** The `did` slot is filled, instead of words. Angular can't tell whether the slot is filled: say so there. */
  slotDid?: unknown;
  className?: string;
  /** Its name. */
  children?: unknown;
};

/**
 * One piece of work in a list, as a line of output: its number in the gutter, its name, which links to it, then its types,
 * each in its colour and written out, and what was done. Inside a page showing cards (`data-work-view="cards"` round it),
 * the same item is a square card, as an element on the periodic table, and the whole card opens it. A name already visited
 * is drawn in the grey. The list round the items is the caller's.
 */
export default function TdsWorkItem(props: WorkItemProps) {
  return (
    <li class={props.className ? `tds-work-item ${props.className}` : "tds-work-item"} data-part="work-item" data-kind={props.types[0]}>
      <span class="tds-work-item-number" data-part="work-item-number" aria-hidden="true">
        {props.number}
      </span>
      <span class="tds-work-item-symbol" data-part="work-item-symbol" aria-hidden="true">
        {props.symbol}
      </span>
      <a class="tds-work-item-name" data-part="work-item-name" href={props.href}>
        {props.children}
      </a>
      <p class="tds-work-item-tags" data-part="work-item-tags">
        <For each={props.types}>
          {(type) => (
            <span key={type}>
              <span class="tds-work-item-type" data-type={type}>
                {type}
              </span>{" " + ""}
            </span>
          )}
        </For>
        <Show when={props.did || props.slotDid}>
          <span class="tds-work-item-did" data-part="work-item-did">
            {props.did}
            <Slot name="did" />
          </span>
        </Show>
      </p>
    </li>
  );
}
