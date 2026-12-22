<script lang="ts">
  import * as parts from "@tasos/svelte";
  import { fieldProps, type Asked } from "../asked.js";

  // One part, drawn; `given` is its settings now, which a test may change.
  const { one: drawing, given }: { one: Asked; given: () => Record<string, unknown> } = $props();
  const { name, text, slots, value, frame } = drawing;
  const all = parts as any;
  const Part = all[name];
  const [first, second, third] = Object.entries(slots);

  // The parts are written with <slot>, and which slots a case fills is known only here: they are handed over as
  // Svelte 5 hands snippets to such a part.
  const filled = () => ({
    $$slots: { ...(text ? { default: true } : {}), ...Object.fromEntries(Object.keys(slots).map((slot) => [slot, true])) },
    ...(text ? { children: words } : {}),
    ...(first ? { [first[0]]: one } : {}),
    ...(second ? { [second[0]]: two } : {}),
    ...(third ? { [third[0]]: three } : {}),
  });
</script>

{#snippet content(runs: readonly any[])}{#each runs as run}{#if typeof run === "string"}{run}{:else if "href" in run}<all.Link href={run.href}>{run.text}</all.Link>{:else}<all.TextField {...fieldProps(run.field, value)} />{/if}{/each}{/snippet}
{#snippet words()}{@render content(text!)}{/snippet}
{#snippet one()}{@render content(first[1])}{/snippet}
{#snippet two()}{@render content(second[1])}{/snippet}
{#snippet three()}{@render content(third[1])}{/snippet}

<svelte:element this={frame.tag} {...frame.attributes}><Part {...given()} {...filled()} /></svelte:element>
