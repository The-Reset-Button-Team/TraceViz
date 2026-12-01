import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const coreEntry = fileURLToPath(
  new URL("./packages/core/src/index.ts", import.meta.url),
);
const algosEntry = fileURLToPath(
  new URL("./packages/algos/src/index.ts", import.meta.url),
);

export default defineConfig({
  resolve: {
    alias: {
      "@traceviz/core": coreEntry,
      "@traceviz/algos": algosEntry,
    },
  },
  test: {
    include: [
      "packages/**/test/**/*.test.ts",
      "apps/**/test/**/*.test.ts",
      "src/**/*.test.ts",
      "tests/**/*.test.ts",
    ],
    environment: "node",
    testTimeout: 120_000,
  },
});
