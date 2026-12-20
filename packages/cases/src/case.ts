/**
 * One way a component is drawn: its props, the text it holds (React's children, Astro's default slot), a field's
 * starting value (React's defaultValue, Astro's value), the state it is shown in (under the pointer, or tabbed to)
 * and the theme. Every framework's version draws every case, and
 * the screenshots must match.
 */
export type Case = {
  /** Unique within its component, in kebab-case: it names the case's page and its story. */
  name: string;
  props: Record<string, string | number | boolean | readonly number[]>;
  text?: string;
  value?: string;
  state?: "hover" | "focus-visible";
  theme?: "light" | "dark";
};
