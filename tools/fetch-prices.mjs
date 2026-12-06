#!/usr/bin/env node
// One-off price lookup by search, for products you have not linked yet.
// Writes a file you review in the app (More -> Load prices). For prices that
// update every week by themselves, use link.mjs and refresh.mjs instead.
//
//   node tools/fetch-prices.mjs larder-backup.json [--only "milk,bread"] [--headless]

import { readFileSync, writeFileSync } from 'node:fs';
import { loadConfig, openBrowser, visit, searchResults, sleep } from './lib.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && a.endsWith('.json'));
if (!file) {
  console.error('Usage: node tools/fetch-prices.mjs larder-backup.json [--only "milk,bread"] [--headless]');
  process.exit(1);
}
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : null;

const backup = JSON.parse(readFileSync(file, 'utf8'));
const config = loadConfig();
const wanted = new Set((backup.stores || []).map((s) => s.name.trim().toLowerCase()));
const stores = config.stores.filter((s) => wanted.has(s.name.toLowerCase()));
let products = backup.products || [];
if (only) products = products.filter((p) => only.some((o) => p.name.toLowerCase().includes(o)));
if (!products.length || !stores.length) {
  console.error('Nothing to look up: no matching products or stores in that backup.');
  process.exit(1);
}

const { browser, page } = await openBrowser({ headless: args.includes('--headless') });
const results = [];
const problems = [];
const blocked = new Set();
console.log(`Looking up ${products.length} product(s) at ${stores.map((s) => s.name).join(', ')}. One page every ${config.delayMs / 1000}s.\n`);

for (const p of products) {
  const q = [p.name, p.unit].filter(Boolean).join(' ');
  for (const st of stores) {
    if (blocked.has(st.name)) continue;
    const state = await visit(page, st.search.replace('{q}', encodeURIComponent(q)));
    if (state === 'blocked') {
      blocked.add(st.name);
      problems.push(`${st.name}: the site blocked or challenged the browser, so it was skipped.`);
      console.log(`  ${st.name}: blocked, skipping this store`);
      continue;
    }
    const [hit] = state === 'ok' ? await searchResults(page, 1) : [];
    if (hit) {
      results.push({ productId: p.id, product: p.name, store: st.name, query: q, matched: hit.title, cents: hit.cents, special: hit.special, url: hit.url });
      console.log(`  ${st.name.padEnd(11)} ${p.name} -> ${hit.title || '?'}  $${(hit.cents / 100).toFixed(2)}${hit.special ? ' (special)' : ''}`);
    } else {
      problems.push(`${st.name}: no price found for "${q}".`);
      console.log(`  ${st.name.padEnd(11)} ${p.name} -> no price found`);
    }
    await sleep(config.delayMs);
  }
}
await browser.close();

const out = `larder-prices-${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(out, JSON.stringify({ kind: 'larder-prices', fetchedAt: new Date().toISOString(), results, problems }, null, 2));
console.log(`\n${results.length} price(s) found, ${problems.length} problem(s). Saved ${out}.`);
console.log('In Larder: More -> Load prices, check each match, then save.');
