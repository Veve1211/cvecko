// Tells search engines that support IndexNow (Bing, Seznam, Yandex, ...) about the live pages.
// Run after a production deploy: node scripts/indexnow.mjs (or --dry-run to check the key file only).
import { readFile } from "node:fs/promises";

const origin = "https://cvecko.cz";
const key = "e2d25cb4c740d6598a6034c9bdab414a";
const keyLocation = `${origin}/${key}.txt`;
const dryRun = process.argv.includes("--dry-run");

async function getText(url) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.text();
}

async function submit() {
  if (dryRun) {
    const local = await readFile(new URL(`../public/${key}.txt`, import.meta.url), "utf8");
    if (local.trim() !== key) throw new Error("IndexNow key file does not match the key.");
    console.log("Validated the IndexNow key file locally. Nothing was sent.");
    return;
  }

  const [sitemap, publishedKey] = await Promise.all([
    getText(`${origin}/sitemap.xml`),
    getText(keyLocation),
  ]);
  if (publishedKey.trim() !== key) throw new Error("The published IndexNow key does not match.");

  const urlList = [...new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]))];
  if (urlList.length === 0 || urlList.some((url) => new URL(url).origin !== origin)) {
    throw new Error("Expected sitemap URLs on the production origin only.");
  }

  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(origin).hostname, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow returned HTTP ${response.status}.`);
  }
  console.log(`IndexNow accepted ${urlList.length} URLs (HTTP ${response.status}).`);
}

submit().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
