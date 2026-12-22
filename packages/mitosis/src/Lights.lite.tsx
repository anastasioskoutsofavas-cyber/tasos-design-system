export type LightsProps = {
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * A window's three lights, outlined in the muted grey: they close nothing, so screen readers skip them. A window whose
 * lights do something draws buttons instead.
 */
export default function TdsLights(props: LightsProps) {
  return (
    <span aria-hidden="true" {...props.attributes} class={props.className ? `tds-lights ${props.className}` : "tds-lights"} data-part="lights">
      <i></i>
      <i></i>
      <i></i>
    </span>
  );
}
