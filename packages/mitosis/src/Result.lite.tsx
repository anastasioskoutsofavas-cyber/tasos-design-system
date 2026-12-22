export type ResultProps = {
  className?: string;
  /** Its words, and the links among them. */
  children?: unknown;
};

/**
 * └ A result under a message, as Claude Code hangs one: the hook, then the words, in the grey. The hook is drawn, not
 * read.
 */
export default function TdsResult(props: ResultProps) {
  return (
    <p class={props.className ? `tds-result ${props.className}` : "tds-result"} data-part="result">
      {props.children}
    </p>
  );
}
