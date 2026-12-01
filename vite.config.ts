import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The legacy apps/web app owns 5173 until Phase 3 moves it to src/legacy.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
  },
  preview: {
    port: 5174,
    strictPort: true,
  },
});
