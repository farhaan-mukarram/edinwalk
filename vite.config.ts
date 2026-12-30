import { nitro } from "nitro/vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  // Serves server/api/ in development, and builds it for the host. The tests call it directly instead.
  // Prerendering saves the page as a file, so no server has to run just to send it.
  plugins: [
    react(),
    tailwindcss(),
    !process.env.VITEST &&
      nitro({ serverDir: "./server", prerender: { routes: ["/"] } }),
  ],
  resolve: { alias: { "@": "/src" } },
  // Vite can't see this one from the page, as it's loaded in a worker. Finding it late reloads the page, which breaks browser tests.
  optimizeDeps: { include: ["highs"] },
  worker: { format: "es" },
  test: { setupFiles: "src/test/setup.ts", testTimeout: 60_000 },
});
