import { For } from "@builder.io/mitosis";

export type TagsProps = {
  items: readonly string[];
  className?: string;
};

/**
 * Where a step happens, as tags in a row: a tool's name per tag, in small capitals in a light outline.
 */
export default function TdsTags(props: TagsProps) {
  return (
    <ul role="list" class={props.className ? `tds-tags ${props.className}` : "tds-tags"} data-part="tags">
      <For each={props.items}>
        {(item, i) => (
          <li key={`${i}-${item}`} class="tds-tags-item" data-part="tags-item">
            {item}
          </li>
        )}
      </For>
    </ul>
  );
}
