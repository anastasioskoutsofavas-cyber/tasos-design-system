// Lint for the whole repo: JavaScript's and TypeScript's recommended rules.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: [".claude/**", "**/dist/**", "**/node_modules/**", "**/.astro/**", "test-results/**", "playwright-report/**", "website/public/storybook/**", "packages/{vue,svelte,angular}/src/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
);
