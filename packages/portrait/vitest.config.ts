// The unit tests: everything under test/ but the browser tests, which Playwright runs.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
