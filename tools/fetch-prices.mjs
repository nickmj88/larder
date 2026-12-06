#!/usr/bin/env node
// Looks up shelf prices for the products in your Larder backup, for your own
// use. It opens each store's public search page in a visible browser, one page
// every few seconds, reads the first result's name and price, and writes a
// file you review and load in the app (More -> Load prices).
//
// Polite by design: a real visible browser, a pause between pages, only the
// items in your price book. No disguises, no proxies, no CAPTCHA solving. If a
// store blocks it, it skips that store and tells you.
//
//   npm install playwright && npx playwright install chromium   (once)
//   node tools/fetch-prices.mjs larder-backup.json [--only "milk,bread"] [--headless]

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && a.endsWith('.json'));
if (!file) {
  console.error('Usage: node tools/fetch-prices.mjs larder-backup.json [--only "milk,bread"] [--headless]');
  process.exit(1);
}
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : null;
const headless = args.includes('--headless');

const backup = JSON.parse(readFileSync(file, 'utf8'));
const config = JSON.parse(readFileSync(join(here, 'stores.json'), 'utf8'));
const wanted = new Set((backup.stores || []).map((s) => s.name.trim().toLowerCase()));
const stores = config.stores.filter((s) => wanted.has(s.name.toLowerCase()));
let products = backup.products || [];
if (only) products = products.filter((p) => only.some((o) => p.name.toLowerCase().includes(o)));

if (!products.length || !stores.length) {
  console.error('Nothing to look up: no matching products or stores in that backup.');
  process.exit(1);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install playwright && npx playwright install chromium');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BLOCKED = /access denied|verify you are (a )?human|unusual traffic|are you a robot|request blocked|pardon our interruption/i;
const PRICE = /\$\s?(\d{1,4})(?:\.(\d{2}))?/;

// Reads the first product tile on a results page. Works from what is shown
// on screen (text), not from the store's internal data.
async function firstResult(page) {
  // Playwright text locators see inside shadow DOM too.
  const prices = page.locator('main >> text=/^\\s*\\$\\s?\\d{1,4}(\\.\\d{2})?\\s*$/');
  try {
    await prices.first().waitFor({ timeout: 15000 });
  } catch {
    return null;
  }
  const handle = await prices.first().elementHandle();
  return handle.evaluate((el) => {
    const up = (n) => n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
    let node = el;
    let text = '';
    for (let i = 0; i < 10 && node; i++) {
      node = up(node);
      if (!node) break;
      text = (node.innerText || '').trim();
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const named = lines.some((l) => /[a-z]{3,}/i.test(l) && !/\$/.test(l) && l.length > 8);
      if (named && lines.length >= 2) break;
    }
    const link = node && node.querySelector && node.querySelector('a[href]');
    return { tile: text, price: el.innerText || el.textContent || '', href: link ? link.href : '' };
  });
}

function parseTile(r) {
  const m = PRICE.exec(r.price);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number(m[2] || 0);
  const lines = r.tile.split('\n').map((l) => l.trim()).filter(Boolean);
  const skip = /^(save|was|special|half price|new|add|sponsored|promoted|\d+ ?(for|x)|per |each|\$)/i;
  const title = lines.find((l) => /[a-z]{3,}/i.test(l) && !skip.test(l) && !/\$/.test(l)) || '';
  const special = /\b(was \$|save \$|half price|special|price drop|low price)/i.test(r.tile);
  return { cents, title, special };
}

const browser = await chromium.launch({ headless });
const page = await browser.newPage();
const results = [];
const problems = [];
const blockedStores = new Set();
console.log(`Looking up ${products.length} product(s) at ${stores.map((s) => s.name).join(', ')}. One page every ${config.delayMs / 1000}s.\n`);

for (const p of products) {
  const q = [p.name, p.unit].filter(Boolean).join(' ');
  for (const st of stores) {
    if (blockedStores.has(st.name)) continue;
    const url = st.search.replace('{q}', encodeURIComponent(q));
    try {
      const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      const body = await page.locator('body').innerText().catch(() => '');
      if ((res && res.status() >= 400) || BLOCKED.test(body.slice(0, 3000))) {
        blockedStores.add(st.name);
        problems.push(`${st.name}: the site blocked or challenged the browser, so it was skipped.`);
        console.log(`  ${st.name}: blocked, skipping this store`);
        continue;
      }
      const raw = await firstResult(page);
      const hit = raw && parseTile(raw);
      if (hit) {
        results.push({ productId: p.id, product: p.name, store: st.name, query: q, matched: hit.title, cents: hit.cents, special: hit.special, url: raw.href || url });
        console.log(`  ${st.name.padEnd(11)} ${p.name} -> ${hit.title || '?'}  $${(hit.cents / 100).toFixed(2)}${hit.special ? ' (special)' : ''}`);
      } else {
        problems.push(`${st.name}: no price found for "${q}".`);
        console.log(`  ${st.name.padEnd(11)} ${p.name} -> no price found`);
      }
    } catch (e) {
      problems.push(`${st.name}: "${q}" failed (${e.message.split('\n')[0]}).`);
    }
    await sleep(config.delayMs);
  }
}
await browser.close();

const out = `larder-prices-${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(out, JSON.stringify({ kind: 'larder-prices', fetchedAt: new Date().toISOString(), results, problems }, null, 2));
console.log(`\n${results.length} price(s) found, ${problems.length} problem(s). Saved ${out}.`);
console.log('In Larder: More -> Load prices, check each match, then save.');
