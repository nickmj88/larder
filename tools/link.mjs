#!/usr/bin/env node
// Link your products to the exact product page at each store, once.
// After this, the weekly refresh reads those pages directly: no guessing.
//
//   node tools/link.mjs "Full cream milk" "2 L"          one product (size optional)
//   node tools/link.mjs --from larder-backup.json        every product not linked yet
//   node tools/link.mjs --list                           what is linked
//   node tools/link.mjs --remove "Full cream milk"
//
// For each store it shows the top results; type a number, s to skip that
// store, or paste a product page address.

import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { loadConfig, loadLinks, saveLinks, openBrowser, visit, searchResults, productPrice, sleep, norm } from './lib.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const links = loadLinks();
const money = (c) => '$' + (c / 100).toFixed(2);

if (flag('--list')) {
  if (!links.products.length) console.log('Nothing linked yet.');
  for (const p of links.products) {
    console.log(`${p.name}${p.unit ? ' (' + p.unit + ')' : ''}`);
    for (const [store, l] of Object.entries(p.stores)) console.log(`   ${store.padEnd(11)} ${l.title}\n               ${l.url}`);
  }
  process.exit(0);
}

if (flag('--remove')) {
  const name = args[args.indexOf('--remove') + 1];
  const before = links.products.length;
  links.products = links.products.filter((p) => norm(p.name) !== norm(name));
  saveLinks(links);
  console.log(before === links.products.length ? `No product called "${name}".` : `Removed "${name}".`);
  process.exit(0);
}

let todo = [];
if (flag('--from')) {
  const backup = JSON.parse(readFileSync(args[args.indexOf('--from') + 1], 'utf8'));
  const linked = new Set(links.products.map((p) => norm(p.name)));
  todo = (backup.products || []).filter((p) => !linked.has(norm(p.name))).map((p) => ({ name: p.name, unit: p.unit || '' }));
} else {
  const words = args.filter((a) => !a.startsWith('--'));
  if (!words[0]) {
    console.log('Usage: node tools/link.mjs "Product name" ["size"]   or   --from larder-backup.json   or   --list');
    process.exit(1);
  }
  todo = [{ name: words[0].trim(), unit: (words[1] || '').trim() }];
}
if (!todo.length) { console.log('Everything in that backup is linked already.'); process.exit(0); }

const config = loadConfig();
// Line reader that works both when typing and when answers are piped in.
const rl = createInterface({ input: process.stdin });
const lines = [];
let waiting = null;
let closed = false;
rl.on('line', (l) => { if (waiting) { const w = waiting; waiting = null; w(l); } else lines.push(l); });
rl.on('close', () => { closed = true; if (waiting) { const w = waiting; waiting = null; w('s'); } });
const ask = (q) => {
  process.stdout.write(q);
  if (lines.length) { const l = lines.shift(); console.log(l); return Promise.resolve(l); }
  if (closed) { console.log('s'); return Promise.resolve('s'); }
  return new Promise((r) => { waiting = r; });
};
const { browser, page } = await openBrowser({ headless: flag('--headless') });
const blocked = new Set();

for (const item of todo) {
  console.log(`\n=== ${item.name}${item.unit ? ' (' + item.unit + ')' : ''} ===`);
  const entry = links.products.find((p) => norm(p.name) === norm(item.name)) || { name: item.name, unit: item.unit, stores: {} };
  const q = [item.name, item.unit].filter(Boolean).join(' ');
  for (const st of config.stores) {
    if (blocked.has(st.name)) continue;
    const state = await visit(page, st.search.replace('{q}', encodeURIComponent(q)));
    if (state === 'blocked') { blocked.add(st.name); console.log(`${st.name}: the site blocked the browser, skipping this store.`); continue; }
    const results = state === 'ok' ? await searchResults(page, 3) : [];
    console.log(`\n${st.name}:`);
    results.forEach((r, i) => console.log(`  ${i + 1}) ${r.title || '(no name)'}  ${money(r.cents)}${r.special ? '  special' : ''}${r.url ? '' : '  [no link]'}`));
    if (!results.length) console.log('  no results');
    const ans = (await ask(`  Pick 1-${results.length || 1}, s to skip, or paste a product page address: `)).trim();
    let chosen = null;
    if (/^https?:\/\//i.test(ans)) {
      if ((await visit(page, ans)) === 'ok') {
        const pp = await productPrice(page);
        chosen = { url: ans, title: (pp && pp.title) || q };
        if (pp) console.log(`  read ${pp.title} ${money(pp.cents)}`);
      }
    } else if (/^\d+$/.test(ans) && results[Number(ans) - 1]) {
      const r = results[Number(ans) - 1];
      if (!r.url) console.log('  That result has no link to its own page. Paste the address instead next time.');
      else chosen = { url: r.url, title: r.title };
    }
    if (chosen) { entry.stores[st.name] = chosen; console.log(`  linked: ${chosen.title}`); }
    await sleep(config.delayMs);
  }
  if (Object.keys(entry.stores).length) {
    if (!links.products.includes(entry)) links.products.push(entry);
    saveLinks(links);
    console.log(`Saved ${item.name}.`);
  }
}

rl.close();
await browser.close();
console.log('\nDone. The weekly refresh will now price these. Run it now with: node tools/refresh.mjs');
