import { For, Show } from "@builder.io/mitosis";
import type { WorkType } from "@tasos/tokens";

/**
 * Each piece: a key of its own, its name (which links to it), where it leads, its two letters on a card, its kinds of
 * work (the first colours the symbol) and what was done, after the types on a row.
 */
export type WorkListItem = {
  key: string;
  name: string;
  href: string;
  symbol: string;
  types: readonly WorkType[];
  did?: string;
};

export type WorkListProps = {
  items: readonly WorkListItem[];
  /** The first item's number, for a list that goes on from another. */
  start?: number;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * A list of work, each piece a work item numbered in the gutter: as rows, a line of output each, or, inside a page showing
 * cards (`data-work-view="cards"` round it), as cards, as many to a row as the page gives (`--cards-columns`). Which view
 * shows is the page's to say, before anything runs, so the list keeps none.
 *
 * The list writes its items itself, not with WorkItem: Angular would put an element of its own between a list and its item.
 */
export default function TdsWorkList(props: WorkListProps) {
  return (
    <ul {...props.attributes} role="list" class={props.className ? `tds-work-list ${props.className}` : "tds-work-list"} data-part="work-list">
      <For each={props.items}>
        {(item, i) => (
          <li key={item.key} class="tds-work-item" data-part="work-item" data-kind={item.types[0]}>
            <span class="tds-work-item-number" data-part="work-item-number" aria-hidden="true">
              {(props.start === undefined ? 1 : props.start) + i}
            </span>
            <span class="tds-work-item-symbol" data-part="work-item-symbol" aria-hidden="true">
              {item.symbol}
            </span>
            <a class="tds-work-item-name" data-part="work-item-name" href={item.href}>
              {item.name}
            </a>
            <p class="tds-work-item-tags" data-part="work-item-tags">
              <For each={item.types}>
                {(type) => (
                  <span key={type}>
                    <span class="tds-work-item-type" data-type={type}>
                      {type}
                    </span>
                    {" " + ""}
                  </span>
                )}
              </For>
              <Show when={item.did}>
                <span class="tds-work-item-did" data-part="work-item-did">
                  {item.did}
                </span>
              </Show>
            </p>
          </li>
        )}
      </For>
    </ul>
  );
}
