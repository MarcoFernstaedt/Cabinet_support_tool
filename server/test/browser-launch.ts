// Starts the Chromium the browser tests drive. Every console e2e test launches through here, first, before it starts a database,
// a server or the demo simulator: a browser that cannot start then fails the test at once with the reason, and leaves nothing
// running that would keep the test process alive (before, the launch came after those had started, outside the try that stops
// them, so a browser that would not start left the file hanging until the runner's own limit).
import { appendFileSync } from "node:fs";
import { basename } from "node:path";
import type { Browser, Page } from "playwright";

/** Long enough for a cold start on a slow runner; Playwright's own default is three minutes. */
export const LAUNCH_TIMEOUT_MS = 30_000;

/** Launches Chromium (the one PLAYWRIGHT_CHROMIUM names, else Playwright's own) or fails within `timeoutMs` saying which and why. */
export async function launchChromium(timeoutMs = LAUNCH_TIMEOUT_MS): Promise<Browser> {
  const { chromium } = await import("playwright");
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM;
  try {
    return recordPages(await chromium.launch({ ...(executablePath ? { executablePath } : {}), timeout: timeoutMs }));
  } catch (e) {
    const which = executablePath ? `PLAYWRIGHT_CHROMIUM=${executablePath}` : "Playwright's own Chromium (PLAYWRIGHT_CHROMIUM is not set)";
    throw new Error(`Chromium did not start within ${timeoutMs / 1000} s: ${which}. ${String((e as Error).message).split("\n")[0]}`);
  }
}

/**
 * With CONSOLE_PAGES_FILE set (CI sets it), every address a page of this browser opens is appended to that file as one line of
 * JSON naming the test file, so the coverage check after the suite can tell which console pages no test opens (console-coverage.ts).
 */
function recordPages(browser: Browser): Browser {
  const file = process.env.CONSOLE_PAGES_FILE;
  if (!file) return browser;
  const test = basename(process.argv[1] ?? "unknown").replace(/\.js$/, "");
  const watch = (page: Page): void => {
    page.on("framenavigated", frame => {
      if (frame !== page.mainFrame()) return;
      appendFileSync(file, `${JSON.stringify({ test, url: frame.url() })}\n`);
    });
  };
  // browser.newPage makes its own context through newContext, so this sees those pages too.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const context = await newContext(...args);
    context.on("page", watch);
    return context;
  };
  return browser;
}
