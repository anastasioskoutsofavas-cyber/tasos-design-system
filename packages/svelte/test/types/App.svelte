<!-- An app's use of the parts, held to their types: only what a part needs has to be given. -->
<script lang="ts">
  import { Link, Message } from "@tasos/svelte";
  import type { ComponentProps } from "svelte";

  // @ts-expect-error A tone is one of the terminal's colours.
  export const wrong: ComponentProps<Message> = { tone: "mauve" };
</script>

<Message>Read <Link href="#notes">the notes</Link></Message>
<Message tone="green" tag="li" className="mine">Done</Message>
