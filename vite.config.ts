// @lovable.dev/vite-tanstack-config already includes tanstackStart, viteReact, tailwindcss,
// tsConfigPaths, VITE_* env injection, the @ path alias and React/TanStack dedupe.
// Do NOT add those plugins manually.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Self-hosted build: Nitro "node-server" preset produces .output/server/index.mjs,
// which runs as a cPanel "Setup Node.js App" (Phusion Passenger) application.
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: { preset: "node-server" },
});
