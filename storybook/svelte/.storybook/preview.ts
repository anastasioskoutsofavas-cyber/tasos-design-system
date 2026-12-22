// Every story is drawn on the system's tokens and font, in its case's theme.
import "@tasos/cases/frame.css";
import "@tasos/svelte/styles.css";
import type { Preview } from "@storybook/svelte-vite";

const preview: Preview = {
  // A story on its own page takes its case's theme. A docs page draws every story on Storybook's light page, so it
  // stays light: one dark story would otherwise turn the whole page.
  beforeEach: ({ parameters, viewMode }) => {
    document.documentElement.dataset.theme = viewMode === "docs" ? "light" : (parameters.theme ?? "light");
  },
  tags: ["autodocs"],
};

export default preview;
