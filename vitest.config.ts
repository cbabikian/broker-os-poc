import { defineConfig } from "vitest/config";

// Domain tests only: plain Node, no app plugins. The rules live in src/domain.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
