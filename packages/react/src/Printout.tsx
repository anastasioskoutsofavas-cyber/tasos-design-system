"use client";

import { ansiColour, linkOf, type Bit, type Block, type LinkLine, type PrintoutSpec } from "@tasos/behaviour";
import { Fragment, type ComponentProps, type ElementType, type MouseEvent, type ReactNode } from "react";
import { cx } from "./cx.js";
import { Glyph } from "./Glyph.js";
import { Link } from "./Link.js";
import { Message } from "./Message.js";
import s from "./Printout.module.css";

/** What a picked name asks for: its page, its words, and the click. */
export type OnShow = (page: string, label: string, e: MouseEvent<HTMLButtonElement>) => void;

export type PrintoutProps = Omit<ComponentProps<"div">, "children"> & {
  /** The page, as data: its title, the line under it, and its words, lists and links. */
  spec: PrintoutSpec;
  /** What draws a link to a page here, such as a router's link: given `href` and its words. The system's link if not. */
  link?: ElementType<{ href: string; children: ReactNode }>;
  /** Prints the page a picked name asks for. Without it, such a name is a link to its page. */
  onShow?: OnShow;
  /** What a screen reader hears after a link that opens a new tab. */
  newTabNote?: string;
};

type Ways = Required<Pick<PrintoutProps, "link" | "newTabNote">> & Pick<PrintoutProps, "onShow">;

function To({ to, ways, children }: { to: Omit<LinkLine, "label">; ways: Ways; children: ReactNode }) {
  const { page, newTab, attributes } = linkOf(to);
  const Page = ways.link;
  return (
    <span className={s.to}>
      {page ? (
        <Page href={to.href}>{children}</Page>
      ) : (
        <Link {...attributes}>
          {children}
          {newTab && <span className={s.read}> {ways.newTabNote}</span>}
        </Link>
      )}
    </span>
  );
}

function bit(b: Bit, ways: Ways): ReactNode {
  if (typeof b === "string") return b;
  if ("type" in b) return <span data-type={b.type}>{b.type}</span>;
  if ("ansi" in b) return <span data-ansi={b.ansi} style={{ color: ansiColour(b.ansi) }}>{b.ansi}</span>;
  if ("muted" in b) return <span className={s.muted}>{b.muted}</span>;
  if ("strong" in b) return <strong className={s.strong}>{b.strong}</strong>;
  if ("code" in b) return <code className={s.code}>{b.code}</code>;
  if ("glyph" in b) return <Glyph kind={b.glyph} />;
  if ("link" in b) return <To to={b} ways={ways}>{b.link}</To>;
  const { onShow } = ways;
  if (!onShow) return <To to={{ href: b.show }} ways={ways}>{b.label}</To>;
  return (
    <button type="button" className={s.pick} data-part="printout-pick" onClick={(e) => onShow(b.show, b.label, e)}>
      {b.label}
    </button>
  );
}

const line = (bits: readonly Bit[], ways: Ways) => bits.map((b, i) => <Fragment key={i}>{bit(b, ways)}</Fragment>);

function part(b: Block, ways: Ways): ReactNode {
  if ("h" in b) return <p className={s.heading} data-heading="">{b.h}</p>;
  if ("h3" in b) return <p className={s.subheading} data-subheading="">{b.h3}</p>;
  if ("p" in b) return <p className={cx(b.tight && s.tight)}>{line(b.p, ways)}</p>;
  if ("dl" in b)
    return (
      <dl className={s.terms}>
        {b.dl.map(([term, value], i) => (
          <div key={i} className={s.pair}>
            <dt className={s.term}>{term}</dt>
            <dd className={s.value}>{value}</dd>
          </div>
        ))}
      </dl>
    );
  if ("links" in b)
    return (
      <ul role="list" className={cx(s.list, s.links)}>
        {b.links.map((l, i) => (
          <li key={i} className={s.item}>
            <To to={l} ways={ways}>{l.label}</To>
          </li>
        ))}
      </ul>
    );
  const [List, items] = "ul" in b ? (["ul", b.ul] as const) : (["ol", b.ol] as const);
  return (
    <List
      role="list"
      className={cx(s.list, "ol" in b && s.numbered, "ul" in b && b.tight && s.tight)}
      data-kind={"ul" in b ? b.kind : undefined}
    >
      {items.map((item, i) => (
        <li key={i} className={s.item}>
          {line(item, ways)}
        </li>
      ))}
    </List>
  );
}

/**
 * A page printed in a terminal, from its data: a ● message with its title, which links the page, and the line under
 * it, then the page's words as terminal text. In a log, a screen reader hears the title as it comes; the rest waits
 * there to be read, rather than read out whole.
 */
export function Printout({
  spec,
  link = Link,
  onShow,
  newTabNote = "(opens in a new tab)",
  className,
  ...rest
}: PrintoutProps) {
  const ways: Ways = { link, onShow, newTabNote };
  return (
    <div {...rest} className={cx(s.printout, className)} data-part="printout" data-kind={spec.kind}>
      <Message>
        <p className={s.name}>
          <To to={{ href: spec.page }} ways={ways}>{spec.title}</To>
        </p>
        <p className={cx(s.line, s.muted)}>{line(spec.sub, ways)}</p>
        <div className={s.body} aria-live="off">
          {spec.body.map((b, i) => (
            <Fragment key={i}>{part(b, ways)}</Fragment>
          ))}
        </div>
      </Message>
    </div>
  );
}
