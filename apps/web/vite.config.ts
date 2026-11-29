import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const coreEntry = fileURLToPath(
  new URL("../../packages/core/src/index.ts", import.meta.url),
);
const algosEntry = fileURLToPath(
  new URL("../../packages/algos/src/index.ts", import.meta.url),
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@traceviz/core": coreEntry,
      "@traceviz/algos": algosEntry,
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
