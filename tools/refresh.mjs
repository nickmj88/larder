#!/usr/bin/env node
// Weekly price refresh. Reads each linked product page (see link.mjs),
// writes app/prices.json, then commits and pushes it so your phone picks it
// up from GitHub Pages. Windows runs this every Wednesday once you have run
// tools/install-weekly.ps1.
//
//   node tools/refresh.mjs              read prices, commit, push
//   node tools/refresh.mjs --no-push    read prices, only write the file
//   node tools/refresh.mjs --headless   no browser window

import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, TOOLS, FEED, loadConfig, loadLinks, openBrowser, visit, productPrice, sleep, norm } from './lib.mjs';

const args = process.argv.slice(2);
const push = !args.includes('--no-push');
const logFile = join(TOOLS, 'refresh.log');
const log = (msg) => {
  console.log(msg);
  try { appendFileSync(logFile, `${new Date().toISOString()} ${msg}\n`); } catch { /* ignore */ }
};
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

if (push) {
  try { git('pull', '--ff-only', '--quiet'); } catch (e) { log(`git pull failed, carrying on: ${e.message.split('\n')[0]}`); }
}

const links = loadLinks();
if (!links.products.length) {
  log('Nothing linked yet. Run: node tools/link.mjs --from larder-backup.json');
  process.exit(1);
}

const config = loadConfig();
const old = existsSync(FEED) ? JSON.parse(readFileSync(FEED, 'utf8')) : { products: [] };
const oldPrice = (name, store) => {
  const p = (old.products || []).find((x) => norm(x.name) === norm(name));
  return p && p.prices && p.prices[store];
};
const words = (t) => new Set(norm(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
const sameProduct = (a, b) => { const wa = words(a); return !wa.size || [...words(b)].some((w) => wa.has(w)); };

const { browser, page } = await openBrowser({ headless: args.includes('--headless') });
const blocked = new Set();
const problems = [];
const products = [];
let fresh = 0;
const now = new Date().toISOString();
log(`Refreshing ${links.products.length} product(s).`);

for (const lp of links.products) {
  const prices = {};
  for (const [store, link] of Object.entries(lp.stores || {})) {
    const keep = () => { const o = oldPrice(lp.name, store); if (o) prices[store] = { ...o, stale: true }; };
    if (blocked.has(store)) { keep(); continue; }
    const state = await visit(page, link.url);
    if (state === 'blocked') {
      blocked.add(store);
      problems.push(`${store}: the site blocked the browser; kept last week's prices.`);
      keep();
      continue;
    }
    const pp = state === 'ok' ? await productPrice(page) : null;
    if (!pp) {
      problems.push(`${store}: no price on the page for ${lp.name}.`);
      keep();
    } else if (pp.title && link.title && !sameProduct(link.title, pp.title)) {
      problems.push(`${store}: the page for ${lp.name} now shows "${pp.title}". Re-link it with link.mjs.`);
      keep();
    } else {
      prices[store] = { cents: pp.cents, special: pp.special, title: link.title || pp.title, url: link.url, at: now };
      fresh++;
    }
    await sleep(config.delayMs);
  }
  products.push({ name: lp.name, unit: lp.unit || '', prices });
}
await browser.close();

const feed = { kind: 'larder-feed', version: 1, updatedAt: now, products, problems };
writeFileSync(FEED, JSON.stringify(feed, null, 2) + '\n');
log(`${fresh} price(s) read, ${problems.length} problem(s). Wrote app/prices.json.`);
problems.forEach((p) => log('  ' + p));

if (push) {
  try {
    git('add', 'app/prices.json', 'tools/links.json');
    const staged = git('diff', '--cached', '--name-only');
    if (staged) {
      git('commit', '--quiet', '-m', `Prices for ${now.slice(0, 10)}`);
      git('push', '--quiet');
      log('Pushed. Your phone gets the new prices next time Larder opens (allow a minute or two for GitHub Pages).');
    } else {
      log('No changes to push.');
    }
  } catch (e) {
    log(`git push failed: ${e.message.split('\n')[0]}`);
    process.exit(1);
  }
}
