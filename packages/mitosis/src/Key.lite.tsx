export type KeyProps = {
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
  /** The key's name. */
  children?: unknown;
};

/**
 * A key, named in the text as a terminal names it, in the text's own type: the element gives it its meaning.
 */
export default function TdsKey(props: KeyProps) {
  return (
    <kbd {...props.attributes} class={props.className ? `tds-key ${props.className}` : "tds-key"} data-part="key">
      {props.children}
    </kbd>
  );
}
