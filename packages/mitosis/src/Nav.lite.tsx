import { For } from "@builder.io/mitosis";
import TdsLights from "./Lights.lite";
import TdsPathTitle from "./PathTitle.lite";
import TdsThemeSwitch from "./ThemeSwitch.lite";

export type NavItem = { key: string; href: string; label: string };

export type NavProps = {
  /** The sections, in the bar's order: each its key (what `current` names), its address and its label. */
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
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * A site's top bar, drawn as a Terminal window's: the title bar, its lights, where you are as the title, then the
 * sections and the dark mode switch. The section you are in is marked: on its own page as the page, inside it (`inside`)
 * as where you are. Where the bar sits on the page is the caller's.
 *
 * The title bar's markup is written here, not with TitleBar: a source can't fill another part's `end` slot. The twin
 * tests hold it to TitleBar's look.
 */
export default function TdsNav(props: NavProps) {
  return (
    <header {...props.attributes} class={props.className ? `tds-nav ${props.className}` : "tds-nav"} data-part="nav">
      <div class="tds-title-bar" data-part="title-bar">
        <TdsLights />
        <span class="tds-title-bar-title" data-part="title-bar-title">
          <TdsPathTitle path={props.path} reading={props.reading} />
        </span>
        <nav aria-label={props.label || "Main"} class="tds-nav-links" data-part="nav-links">
          <For each={props.items}>
            {(item) => (
              <a
                key={item.key}
                href={item.href}
                class="tds-nav-link"
                data-part="nav-link"
                aria-current={item.key === props.current ? (props.inside ? "true" : "page") : undefined}
              >
                {item.label}
              </a>
            )}
          </For>
        </nav>
        <TdsThemeSwitch />
      </div>
    </header>
  );
}
