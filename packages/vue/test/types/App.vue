<!-- An app's use of the parts, held to their types: only what a part needs has to be given. -->
<script setup lang="ts">
import { Link, Message } from "@tasos/vue";
</script>

<template>
  <Message>Read <Link href="#notes">the notes</Link></Message>
  <Message tone="green" tag="li" className="mine">Done</Message>
  <!-- @vue-expect-error A tone is one of the terminal's colours. -->
  <Message tone="mauve">No</Message>
</template>
