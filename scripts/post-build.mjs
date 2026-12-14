import { access, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT_DIR = path.resolve("out");
const CSP_META_PATTERN = /<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i;

async function collectHtmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectHtmlFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      files.push(fullPath);
    }
  }
  return files;
}

async function run() {
  const htmlFiles = await collectHtmlFiles(OUT_DIR);
  let updated = 0;

  for (const file of htmlFiles) {
    const original = await readFile(file, "utf8");
    const match = original.match(CSP_META_PATTERN);
    if (!match) continue;

    const meta = match[0];
    const withoutMeta = original.replace(CSP_META_PATTERN, "");
    const headIndex = withoutMeta.search(/<head(\s[^>]*)?>/i);
    if (headIndex === -1) continue;

    const openTagMatch = withoutMeta
      .slice(headIndex)
      .match(/^<head(\s[^>]*)?>/i);
    if (!openTagMatch) continue;

    const insertAt = headIndex + openTagMatch[0].length;
    const withMetaFirst =
      withoutMeta.slice(0, insertAt) + meta + withoutMeta.slice(insertAt);

    if (withMetaFirst !== original) {
      await writeFile(file, withMetaFirst);
      updated += 1;
    }
  }

  await access(path.join(OUT_DIR, ".nojekyll"));
  await access(path.join(OUT_DIR, "CNAME"));

  console.log(`Post-build CSP placement updated ${updated} HTML file(s).`);
}

await run();
