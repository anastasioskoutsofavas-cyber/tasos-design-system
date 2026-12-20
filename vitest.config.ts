import { defineConfig } from "vitest/config";

// The repository's own tests (the packages run theirs): the twin tests' unit checks.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
