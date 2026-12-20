import type { ComponentProps, ElementType, ReactNode } from "react";
import { cx } from "./cx.js";
import { PathTitle } from "./PathTitle.js";
import { ThemeSwitch } from "./ThemeSwitch.js";
import { TitleBar } from "./TitleBar.js";
import s from "./Nav.module.css";

/** One of a site's sections, as its bar names it: its key (what `current` names), its address and its label. */
export type NavItem = { key: string; href: string; label: ReactNode };

export type NavProps<C extends ElementType = "a"> = {
  /** The sections, in the bar's order. */
  items: readonly NavItem[];
  /** The key of the section you are in, if any. */
  current?: string;
  /** You are inside that section (a project inside Work), not on its own page. */
  inside?: boolean;
  /** Where you are, as a shell names its folder: the bar's title ("~/work/garden"). */
  path: string;
  /** A page read through: once you scroll, the title says the pager and how far you've read. */
  reading?: boolean;
  /** What screen readers call the sections. */
  label?: string;
  /**
   * Draws each section's link: an <a>, or a router's link that draws a plain anchor, which gets the href, the class,
   * the data-part, aria-current and the label. Not the system's Link, whose looks would tie with the nav's.
   */
  link?: C;
  className?: string;
} & Omit<ComponentProps<"header">, "children" | "className">;

/**
 * A site's top bar, drawn as a Terminal window's: the title bar, its lights, where you are as the title (the path
 * title, which follows a long read), then the sections and the dark mode switch. The section you are in is marked:
 * on its own page as the page (`aria-current="page"`), inside it (`inside`) as where you are (`"true"`). Where the bar
 * sits on the page is the caller's.
 */
export function Nav<C extends ElementType = "a">({
  items,
  current,
  inside = false,
  path,
  reading = false,
  label = "Main",
  link,
  className,
  ...rest
}: NavProps<C>) {
  const Anchor: ElementType = link ?? "a";
  const here = (key: string) => (key === current ? (inside ? "true" : "page") : undefined);
  return (
    <header {...rest} className={cx(s.nav, className)} data-part="nav">
      <TitleBar
        end={
          <>
            <nav aria-label={label} className={s.links} data-part="nav-links">
              {items.map((item) => (
                <Anchor
                  key={item.key}
                  href={item.href}
                  className={s.link}
                  data-part="nav-link"
                  aria-current={here(item.key)}
                >
                  {item.label}
                </Anchor>
              ))}
            </nav>
            <ThemeSwitch />
          </>
        }
      >
        <PathTitle path={path} reading={reading} />
      </TitleBar>
    </header>
  );
}
