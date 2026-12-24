# stealth-crawl

Stealth browser fetch layer using [Patchright](https://github.com/nicenathapong/patchright). Renders JS-heavy pages and bypasses anti-bot detection without paid crawling credits.

## What it does

- Launches a stealth Chromium instance with automation markers suppressed
- Rotates viewport sizes, user agents, timezones, and locales across a pool of realistic browser profiles
- Adds human-like jitter between requests (2–8 seconds)
- Scrolls pages to trigger lazy-loaded content
- Uses disposable browser profiles (auto-deleted on cleanup)
- Returns extracted text, HTML, and links from each page

## Install

```bash
npm install stealth-crawl
npx patchright install chromium
```

## CLI usage

```bash
# Basic fetch — prints extracted text
npx stealth-crawl https://example.com

# Full JSON output (text, html, links, status)
npx stealth-crawl --json https://example.com

# Multiple URLs, visible browser window
npx stealth-crawl --headed https://site-a.com https://site-b.com

# Cap fetches, longer wait for slow SPAs
npx stealth-crawl --cap 10 --wait 8000 https://slow-spa.com
```

### CLI options

| Flag | Default | Description |
|------|---------|-------------|
| `--cap <n>` | 50 | Max fetches per session |
| `--headed` | off | Show the browser window |
| `--scroll-depth <n>` | 5 | Scroll iterations to trigger lazy content |
| `--wait <ms>` | 5000 | Wait time after page load |
| `--json` | off | Output full JSON per URL |

## Library usage

```javascript
import { makeStealthFetcher } from "stealth-crawl";

const fetcher = makeStealthFetcher({ cap: 20 });

const result = await fetcher.fetch("https://example.com");
// result: { ok: true, text: "...", links: [...], html: "..." }

console.log(`Fetches used: ${fetcher.used()} of ${fetcher.cap}`);

// Always clean up when done — closes the browser and deletes the temp profile
await fetcher.cleanup();
```

### `makeStealthFetcher(options)`

| Option | Default | Description |
|--------|---------|-------------|
| `cap` | 50 | Max fetches before the instance refuses new requests |
| `headless` | true | Run browser headlessly |
| `scrollDepth` | 5 | Number of scroll-down iterations per page |
| `waitMs` | 5000 | Milliseconds to wait after initial page load |

### Return value from `fetch(url)`

```typescript
{
  ok: boolean;       // true if HTTP status < 400 and no errors
  text: string;      // Extracted innerText (up to 60k chars)
  links: Array<{ href: string; text: string }>;  // Up to 200 links
  html: string;      // Full page HTML
  error?: string;    // Error message when ok is false
  capped?: boolean;  // True when the cap was reached
}
```

## How it works

1. **Profile rotation** — each session picks a random profile (viewport, UA, timezone, locale) from a pool of 8 realistic configurations
2. **Patchright** — a Playwright fork with patches that suppress `navigator.webdriver` and other automation signals that anti-bot systems detect
3. **Disposable profiles** — a fresh temp directory per session, deleted on cleanup, so no cookies or state persist
4. **Rate limiting** — 2–8 second jitter between requests to avoid triggering rate limits
5. **Lazy content** — scrolls the page to trigger intersection-observer-based lazy loading before extracting text

## License

MIT
