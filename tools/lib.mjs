// Shared helpers for Larder's price tools. Runs on your own computer.
//
// Reads what a store's public pages show: the product's structured data
// (the schema.org block pages publish for search engines) or, failing that,
// the price text on screen. A visible browser, a pause between pages, no
// disguises. If a store blocks it, that store is skipped.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOOLS = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(TOOLS, '..');
export const LINKS = join(TOOLS, 'links.json');
export const FEED = join(ROOT, 'app', 'prices.json');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const BLOCKED = /access denied|verify you are (a )?human|unusual traffic|are you a robot|request blocked|pardon our interruption/i;
const PRICE = /\$\s?(\d{1,4})(?:\.(\d{2}))?/;

export function loadConfig() {
  const path = process.env.LARDER_STORES || join(TOOLS, 'stores.json');
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadLinks() {
  if (!existsSync(LINKS)) return { products: [] };
  const data = JSON.parse(readFileSync(LINKS, 'utf8'));
  if (!Array.isArray(data.products)) data.products = [];
  return data;
}

export function saveLinks(data) {
  data.products.sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync(LINKS, JSON.stringify(data, null, 2) + '\n');
}

export const norm = (s) => String(s || '').trim().toLowerCase();

export function toCents(text) {
  const m = PRICE.exec(String(text || ''));
  return m ? Number(m[1]) * 100 + Number(m[2] || 0) : null;
}

export function isSpecial(text) {
  return /\b(was \$|save \$|half price|special|price drop|low price|% off)/i.test(String(text || ''));
}

// Product price from schema.org JSON-LD blocks (an array of script texts).
export function priceFromJsonLd(blocks) {
  const offersOf = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) { for (const n of node) { const r = offersOf(n); if (r) return r; } return null; }
    if (node['@graph']) return offersOf(node['@graph']);
    const type = [].concat(node['@type'] || []).map(String);
    if (type.includes('Product') && node.offers) {
      const offer = [].concat(node.offers)[0] || {};
      const raw = offer.price ?? offer.lowPrice ?? (offer.priceSpecification && offer.priceSpecification.price);
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return { cents: Math.round(n * 100), title: String(node.name || '') };
    }
    return null;
  };
  for (const b of blocks) {
    try { const r = offersOf(JSON.parse(b)); if (r) return r; } catch { /* not JSON */ }
  }
  return null;
}

// Name of a product tile from its visible text.
export function titleFromTile(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const skip = /^(save|was|special|half price|new|add|sponsored|promoted|\d+ ?(for|x)|per |each|\$|in stock|out of stock|quantity)/i;
  return lines.find((l) => /[a-z]{3,}/i.test(l) && !skip.test(l) && !/\$/.test(l)) || '';
}

export async function openBrowser({ headless = false } = {}) {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error('Playwright is not installed. In the larder folder run:\n  npm install\n  npx playwright install chromium');
    process.exit(1);
  }
  const browser = await chromium.launch({ headless });
  const page = await browser.newPage();
  return { browser, page };
}

// Opens a URL. Returns 'blocked', 'error' or 'ok'.
export async function visit(page, url) {
  try {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    const body = await page.locator('body').innerText().catch(() => '');
    if ((res && res.status() >= 400) || BLOCKED.test(body.slice(0, 3000))) return 'blocked';
    return 'ok';
  } catch {
    return 'error';
  }
}

// Up to n product tiles on a search results page: { title, cents, special, url }.
export async function searchResults(page, n = 3) {
  const prices = page.locator('main >> text=/^\\s*\\$\\s?\\d{1,4}(\\.\\d{2})?\\s*$/');
  try { await prices.first().waitFor({ timeout: 15000 }); } catch { return []; }
  const count = Math.min(await prices.count(), 40);
  const out = [];
  const seen = new Set();
  for (let i = 0; i < count && out.length < n; i++) {
    const handle = await prices.nth(i).elementHandle();
    if (!handle) continue;
    const tile = await handle.evaluate((el) => {
      const up = (x) => x.parentElement || (x.getRootNode && x.getRootNode().host) || null;
      let node = el;
      let text = '';
      for (let k = 0; k < 10 && node; k++) {
        node = up(node);
        if (!node) break;
        text = (node.innerText || '').trim();
        const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length >= 2 && lines.some((l) => /[a-z]{3,}/i.test(l) && !/\$/.test(l) && l.length > 8)) break;
      }
      const roots = [node, node && node.shadowRoot].filter(Boolean);
      let best = '';
      for (const r of roots) {
        for (const a of r.querySelectorAll('a[href]')) {
          const h = a.href;
          if (/product|\/p\/|\/productdetails\//i.test(h)) { best = h; break; }
          if (!best && (a.innerText || '').trim().length > 8) best = h;
        }
        if (best) break;
      }
      return { text, price: el.innerText || el.textContent || '', href: best };
    });
    const key = tile.href || tile.text;
    if (seen.has(key)) continue;
    seen.add(key);
    const cents = toCents(tile.price);
    if (!cents) continue;
    out.push({ title: titleFromTile(tile.text), cents, special: isSpecial(tile.text), url: tile.href });
  }
  return out;
}

// Price on a single product page: { title, cents, special } or null.
export async function productPrice(page) {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents().catch(() => []);
  const ld = priceFromJsonLd(blocks);
  const h1 = (await page.locator('h1').first().innerText({ timeout: 3000 }).catch(() => '')).trim();
  const top = (await page.locator('main').first().innerText({ timeout: 5000 }).catch(() => '')).slice(0, 1500);
  if (ld) return { title: ld.title || h1, cents: ld.cents, special: isSpecial(top) };
  const first = await searchResults(page, 1);
  if (first.length) return { title: h1 || first[0].title, cents: first[0].cents, special: first[0].special || isSpecial(top) };
  return null;
}
