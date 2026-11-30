import { defineConfig } from "vitest/config";

export default defineConfig({
  ssr: {
    resolve: {
      // Resolve SDK TypeScript source when running tests
      conditions: ["bravia-dev"],
    },
  },
});
