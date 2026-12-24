/**
 * stealth-crawl — sandboxed browser fetch layer using Patchright.
 *
 * Renders JS-heavy pages and bypasses anti-bot detection without paid crawling
 * credits. Uses Patchright's bundled Chromium with automation markers suppressed,
 * disposable profiles per session (auto-deleted), and headless by default.
 */

let chromium;
try {
  ({ chromium } = await import("patchright"));
} catch {
  chromium = null;
}

import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const PROFILES = [
  { viewport: { width: 1920, height: 1080 }, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/Chicago" },
  { viewport: { width: 1440, height: 900 }, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/Chicago" },
  { viewport: { width: 1536, height: 864 }, ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/New_York" },
  { viewport: { width: 1366, height: 768 }, ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/Los_Angeles" },
  { viewport: { width: 2560, height: 1440 }, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/Denver" },
  { viewport: { width: 1680, height: 1050 }, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/Chicago" },
  { viewport: { width: 1920, height: 1200 }, ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/New_York" },
  { viewport: { width: 1280, height: 800 }, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36", locale: "en-US", timezone: "America/Chicago" },
];

function pickProfile() {
  return PROFILES[Math.floor(Math.random() * PROFILES.length)];
}

function jitter(minMs, maxMs) {
  return new Promise(resolve => setTimeout(resolve, minMs + Math.random() * (maxMs - minMs)));
}

/**
 * Factory: returns { fetch, used, cleanup, cap }.
 * fetch(url) → { ok, text, links, html, error }
 */
export function makeStealthFetcher({ cap = 50, headless = true, scrollDepth = 5, waitMs = 5000 } = {}) {
  if (!chromium) {
    return {
      fetch: async () => ({ ok: false, text: "", links: [], html: "", error: "patchright not installed — run: npx patchright install chromium" }),
      used: () => 0,
      cleanup: async () => {},
      cap,
    };
  }

  let used = 0;
  let context = null;
  let profileDir = null;
  let lastCall = 0;

  async function ensureContext() {
    if (context) return context;
    profileDir = await mkdtemp(path.join(tmpdir(), "stealth-crawl-"));
    const profile = pickProfile();
    context = await chromium.launchPersistentContext(profileDir, {
      headless,
      viewport: profile.viewport,
      userAgent: profile.ua,
      locale: profile.locale,
      timezoneId: profile.timezone,
      args: [
        "--disable-blink-features=AutomationControlled",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-sync",
        "--disable-translate",
      ],
      ignoreDefaultArgs: ["--enable-automation"],
    });
    return context;
  }

  async function fetchUrl(url) {
    if (used >= cap) return { ok: false, text: "", links: [], html: "", error: `stealth cap reached (${cap})`, capped: true };
    const wait = lastCall + 2000 - Date.now();
    if (wait > 0) await jitter(wait, wait + 6000);
    else if (used > 0) await jitter(2000, 8000);
    lastCall = Date.now();
    used++;

    const ctx = await ensureContext();
    const page = await ctx.newPage();
    try {
      let response;
      try {
        response = await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
      } catch (navErr) {
        if (navErr.message?.includes("Timeout")) {
          response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
        } else {
          throw navErr;
        }
      }

      await page.waitForTimeout(waitMs);

      await page.evaluate(async (depth) => {
        for (let i = 0; i < depth; i++) {
          window.scrollBy(0, 800);
          await new Promise(r => setTimeout(r, 300));
        }
        window.scrollTo(0, 0);
      }, scrollDepth);
      await page.waitForTimeout(1000);

      const text = await page.evaluate(() => document.body.innerText);
      const html = await page.content();
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll("a"))
          .map(a => ({ href: a.href, text: (a.innerText || "").trim() }))
          .filter(l => l.text && l.href)
      );

      const status = response?.status() || 0;
      if (status >= 400) {
        return { ok: false, text: text || "", links, html, error: `http ${status}` };
      }

      return { ok: true, text: (text || "").substring(0, 60000), links: links.slice(0, 200), html };
    } catch (err) {
      return { ok: false, text: "", links: [], html: "", error: String(err.message ?? err) };
    } finally {
      await page.close().catch(() => {});
    }
  }

  async function cleanup() {
    if (context) {
      try { await context.close(); } catch {}
      context = null;
    }
    if (profileDir) {
      try { await rm(profileDir, { recursive: true, force: true }); } catch {}
      profileDir = null;
    }
  }

  return { fetch: fetchUrl, used: () => used, cleanup, cap };
}
