"use client";

import { attachGlide, cardPlaces, type CardSize } from "@tasos/behaviour";
import { Fragment, useEffect, useMemo, useRef, type CSSProperties, type ElementType } from "react";
import { cx } from "./cx.js";
import { WorkItem } from "./WorkItem.js";
import type { WorkListItem } from "./WorkList.js";
import s from "./WorkTable.module.css";

/** One piece of work in the table: what a list takes, and how much it matters. */
export type WorkTableItem = WorkListItem & {
  /** Its number, where the table shows only some of the work: else its place in `items`. */
  number?: number;
  /** Its card's size: how many columns wide (1 or 2), and how many half squares high (2, 3 or 4). How much it matters, too: what the table lacks to be full goes to the largest first. */
  size?: CardSize;
  /** The group it is in, by the name over it in the list: the pieces of a group come one after another. */
  group?: string;
};

export type WorkTableProps<C extends ElementType = "a"> = {
  /** The pieces of work, in order. Give it fewer, and the ones left close up. */
  items: readonly WorkTableItem[];
  /** The element a group's name is, for the page's own outline. */
  heading?: "h2" | "h3" | "h4";
  /** Draws each name's link: an <a>, or a router's link that draws a plain anchor, handed to every work item. */
  link?: C;
  className?: string;
};

/**
 * Work whose cards say what matters most: inside a page showing cards (`data-work-view="cards"` round it), a periodic
 * table whose cards differ in size, laid with no gap between them on any screen, the letters on each as large as its card
 * allows. As rows it is a list in groups, each under its name. The places are worked out beforehand for every width, so
 * nothing moves as the page loads; when the table is narrowed or the window resized, each piece glides to its new place.
 */
export function WorkTable<C extends ElementType = "a">({ items, heading: Heading = "h3", link, className }: WorkTableProps<C>) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => attachGlide(root.current!), []);
  // By the sizes themselves: a page that draws again with a new list of the same pieces doesn't lay them anew.
  const sizes = JSON.stringify(items.map((item) => item.size ?? null));
  const places = useMemo(() => cardPlaces((JSON.parse(sizes) as (CardSize | null)[]).map((size) => size ?? undefined)), [sizes]);
  const groups: { key: string; name?: string; from: number; items: WorkTableItem[] }[] = [];
  items.forEach((item, i) => {
    const last = groups.at(-1);
    if (last && last.name === item.group) last.items.push(item);
    // A name that comes back is another group of that name.
    else groups.push({ key: `${groups.filter((g) => g.name === item.group).length} ${item.group ?? ""}`, name: item.group, from: i, items: [item] });
  });
  return (
    <div ref={root} className={cx(s.table, className)} data-part="work-table">
      <div className={s.cards} data-part="work-table-cards">
        {groups.map((group) => (
          <Fragment key={group.key}>
            {group.name !== undefined && (
              <Heading className={s.group} data-part="work-table-group">
                {group.name}
              </Heading>
            )}
            <ul role="list" aria-label={group.name} className={s.list} data-part="work-list">
              {group.items.map((item, i) => (
                <WorkItem
                  key={item.key}
                  number={item.number ?? group.from + i + 1}
                  symbol={item.symbol}
                  href={item.href}
                  types={item.types}
                  did={item.did}
                  link={link}
                  style={places[group.from + i] as CSSProperties}
                >
                  {item.name}
                </WorkItem>
              ))}
            </ul>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
