import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": "/src" } },
  // Vite can't see this one from the page, as it's loaded in a worker. Finding it late reloads the page, which breaks browser tests.
  optimizeDeps: { include: ["highs"] },
  worker: { format: "es" },
  test: { setupFiles: "src/test/setup.ts", testTimeout: 60_000 },
});
