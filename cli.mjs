#!/usr/bin/env node

import { makeStealthFetcher } from "./index.mjs";

const args = process.argv.slice(2);
const flags = {};
const urls = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--cap" && args[i + 1]) { flags.cap = Number(args[++i]); continue; }
  if (args[i] === "--headed") { flags.headless = false; continue; }
  if (args[i] === "--scroll-depth" && args[i + 1]) { flags.scrollDepth = Number(args[++i]); continue; }
  if (args[i] === "--wait" && args[i + 1]) { flags.waitMs = Number(args[++i]); continue; }
  if (args[i] === "--json") { flags.json = true; continue; }
  if (args[i] === "--help" || args[i] === "-h") {
    console.log(`stealth-crawl — fetch JS-rendered pages through a stealth browser

Usage:
  stealth-crawl [options] <url> [url...]

Options:
  --cap <n>           Max fetches per session (default: 50)
  --headed            Show the browser window
  --scroll-depth <n>  Scroll iterations to trigger lazy content (default: 5)
  --wait <ms>         Wait time after page load in ms (default: 5000)
  --json              Output full JSON (text, links, html, status)
  --help, -h          Show this help

Examples:
  stealth-crawl https://example.com
  stealth-crawl --json --headed https://example.com https://other.com
  stealth-crawl --cap 10 --wait 8000 https://spa-heavy-site.com`);
    process.exit(0);
  }
  if (!args[i].startsWith("-")) urls.push(args[i]);
}

if (urls.length === 0) {
  console.error("Error: at least one URL required. Run with --help for usage.");
  process.exit(1);
}

const fetcher = makeStealthFetcher({
  cap: flags.cap,
  headless: flags.headless !== false,
  scrollDepth: flags.scrollDepth,
  waitMs: flags.waitMs,
});

try {
  for (const url of urls) {
    const result = await fetcher.fetch(url);
    if (flags.json) {
      console.log(JSON.stringify({ url, ...result }, null, 2));
    } else if (result.ok) {
      console.log(`--- ${url} (${result.text.length} chars, ${result.links.length} links) ---`);
      console.log(result.text.substring(0, 2000));
      if (result.text.length > 2000) console.log(`\n... (${result.text.length - 2000} more chars, use --json for full output)`);
    } else {
      console.error(`FAIL ${url}: ${result.error}`);
    }
  }
} finally {
  await fetcher.cleanup();
}
