import { defineConfig } from "vite";

// The `rote` CLI (and the server it can start), bundled for Node. Dependencies stay external.
export default defineConfig({
  publicDir: false,
  build: { ssr: "src/cli/rote.ts", outDir: "dist-cli", emptyOutDir: true, target: "node20" },
});
