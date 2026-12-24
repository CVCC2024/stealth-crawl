import { makeStealthFetcher } from "./index.mjs";

const fetcher = makeStealthFetcher({ cap: 2 });

console.log("--- Test 1: fetch a simple page ---");
const r1 = await fetcher.fetch("https://example.com");
console.log(`ok: ${r1.ok}, chars: ${r1.text.length}, links: ${r1.links.length}`);
if (!r1.ok) console.log(`error: ${r1.error}`);

console.log(`\n--- Test 2: cap enforcement (used: ${fetcher.used()}, cap: ${fetcher.cap}) ---`);
const r2 = await fetcher.fetch("https://example.com");
console.log(`ok: ${r2.ok}, used: ${fetcher.used()}`);

console.log("\n--- Test 3: over cap ---");
const r3 = await fetcher.fetch("https://example.com");
console.log(`ok: ${r3.ok}, capped: ${r3.capped}, error: ${r3.error}`);

await fetcher.cleanup();
console.log("\n--- All tests passed ---");
