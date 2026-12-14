import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      undici: fileURLToPath(new URL("./src/lib/undiciBrowserStub.ts", import.meta.url)),
    },
  },
  server: {
    port: 3000,
    watch: {
      ignored: ["**/coverage/**", "**/dist/**", "**/playwright-report/**", "**/test-results/**"],
    },
  },
  preview: {
    port: 3000,
  },
  build: {
    outDir: "dist",
    // ccxt is intentionally split into a lazy chunk loaded only for exchange operations.
    chunkSizeWarningLimit: 9000,
  },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./src/tests/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/tests/**", "src/**/*.test.{ts,tsx}"],
    },
  },
  lint: {
    ignorePatterns: [
      "dist/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "public/**",
      "pnpm-lock.yaml",
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    ignorePatterns: [
      "dist/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "public/**",
      "pnpm-lock.yaml",
    ],
  },
  staged: {
    "*": "vp check --fix",
  },
});
