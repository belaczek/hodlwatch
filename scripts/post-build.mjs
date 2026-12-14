import { access, copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const DIST_DIR = path.resolve("dist");
const indexFile = path.join(DIST_DIR, "index.html");

// GitHub Pages serves directory index files for nested routes. Copy the SPA
// shell for `/app` and as the 404 fallback so deep links work on static hosting.
await mkdir(path.join(DIST_DIR, "app"), { recursive: true });
await copyFile(indexFile, path.join(DIST_DIR, "app", "index.html"));
await copyFile(indexFile, path.join(DIST_DIR, "404.html"));

await access(path.join(DIST_DIR, ".nojekyll"));
await access(path.join(DIST_DIR, "CNAME"));

console.log("Post-build SPA routes and deployment files ready.");
