/**
 * A run of content: words, a link (drawn with the framework's own Link), or a text field holding the case's value
 * (one line, or two lines that grow to four), drawn with the framework's own TextField.
 */
export type Run = string | { text: string; href: string } | { field: "line" | "lines" };

/** What a caller writes into a part: words, or words, links and fields in a row. */
export type Content = string | readonly Run[];

type Plain = string | number | boolean;
/** A plain record: one of a part's items, options or settings, handed over as it is. */
export type Item = Readonly<Record<string, Plain>>;
/**
 * A prop's value: plain, or a list or a record of such values, nested as deep as a part's data goes (an organism's items,
 * each with a list of its own).
 */
export type Prop = Plain | readonly Prop[] | { readonly [key: string]: Prop };

/**
 * One way a component is drawn: its props, the content it holds (`text`: React's children, Astro's default slot;
 * `slots`: React's props of the same names, Astro's named slots), a field's starting value (React's defaultValue,
 * Astro's value), the state it is shown in (under the pointer, or tabbed to), the theme, and the attributes of the
 * element it is drawn in (`around`), for a part whose look follows the page round it. Every framework's version draws
 * every case, and the screenshots must match.
 */
export type Case = {
  /** Unique within its component, in kebab-case: it names the case's page and its story. */
  name: string;
  props: Readonly<Record<string, Prop>>;
  text?: Content;
  slots?: Readonly<Record<string, Content>>;
  value?: string;
  state?: "hover" | "focus-visible";
  theme?: "light" | "dark";
  around?: Readonly<Record<string, string>>;
};

/** A content's runs: words alone are one run. */
export const runs = (content: Content): readonly Run[] => (typeof content === "string" ? [content] : content);
