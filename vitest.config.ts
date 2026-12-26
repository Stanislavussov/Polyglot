import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    setupFiles: ["./packages/core/src/test-setup.ts", "./test/patient-wait.ts"],
    // Longer than a wait in test/patient-wait.ts, so a failed wait names what it waited for. Some game simulations also
    // take most of the default five seconds when every core is busy.
    testTimeout: 15_000,
    // Exclude agent-local worktrees/scratch (e.g. .claude/worktrees/*) from test collection,
    // and the real-DB integration lane (Task 71) so `pnpm test` stays fast and mock-only.
    exclude: [...configDefaults.exclude, "**/.claude/**", "**/*.integration.test.ts"],
    coverage: {
      provider: "v8",
    },
  },
});
