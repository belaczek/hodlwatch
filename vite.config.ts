import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { access, copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite-plus";

// GitHub Pages serves directory index files for nested routes. Emit the SPA
// shell for `/app` and as the 404 fallback so deep links work on static hosting.
const spaRoutesPlugin = (): Plugin => ({
  name: "hodlwatch-spa-routes",
  async closeBundle() {
    const distDir = path.resolve("dist");
    const indexFile = path.join(distDir, "index.html");
    await mkdir(path.join(distDir, "app"), { recursive: true });
    await copyFile(indexFile, path.join(distDir, "app", "index.html"));
    await copyFile(indexFile, path.join(distDir, "404.html"));
    await access(path.join(distDir, ".nojekyll"));
    await access(path.join(distDir, "CNAME"));
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), spaRoutesPlugin()],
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
