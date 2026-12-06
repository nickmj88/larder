# Larder

A personal, non-commercial rebuild of the WiseList idea, without the paywall: a grocery list
that compares stores, a meal planner, to-do lists and notes, and a bills
tracker. Everything WiseList+ charges for is just on.

Built with the Replica skills. The plan is in `replica/`: `recon.md`,
`features.csv`, `architecture.md`, `design/`, `build-log.md`.

## Prices

Larder keeps a **price book**: the price of each product at each store. You
can type prices in (tap any item), or let your PC refresh them every
Wednesday, when the supermarkets change their specials. That is also how
WiseList collects its prices: a weekly snapshot of the stores' published
online prices.

### Weekly price refresh (Windows)

How it works: you link each product to its page at each store once. Every
Wednesday your PC opens those pages in a browser window, one every 4
seconds, reads the price (from the page's search-engine data, or the price
on screen), and pushes `app/prices.json` to this repo. Larder on your phone
picks the new prices up next time it opens, and shows how fresh they are.

It does not disguise itself or get around blocks. If a store blocks it, that
store keeps last week's prices and the log says so.

**One-time setup** (PowerShell, in a folder of your choice):

1. Install [Node.js LTS](https://nodejs.org) and [Git for Windows](https://git-scm.com).
2. Get the code and the browser:
   ```powershell
   git clone https://github.com/nickmj88/larder.git
   cd larder
   npm install
   npx playwright install chromium
   ```
   The first `git push` asks you to sign in to GitHub in a browser; Git
   remembers it after that.
3. Link your products. In Larder on your phone: **More -> Save backup**, copy
   the file to the `larder` folder, then:
   ```powershell
   node tools\link.mjs --from larder-backup-2026-12-09.json
   ```
   For each product and store it shows the top results. Type the number of
   the right one, `s` to skip, or paste the product's page address. One at
   a time works too: `node tools\link.mjs "Full cream milk" "2 L"`.
4. Try a refresh now: `node tools\refresh.mjs`
5. Schedule it for every Wednesday at 10am (or pick a time with `-Time "18:30"`):
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\install-weekly.ps1
   ```
   If the PC is off or asleep then, it runs as soon as it can afterwards.
   Remove it with `-Remove`.

**Day to day:**
- New product you buy often? `node tools\link.mjs "Greek yoghurt" "1 kg"`.
- `node tools\link.mjs --list` shows what is linked; `--remove "name"` unlinks.
- Results of each run are in `tools\refresh.log`. The app also shows how
  many prices could not be read.
- If a store moves a product to a new page, the refresh notices the name
  no longer matches, keeps the old price, and asks you to re-link it.
- Prices on the stores' websites are their default (usually metro) prices,
  and can differ a little from your local store.
- A price you type in the app wins until the next Wednesday refresh.
- `app/prices.json` is public, like the rest of this repo: product names and
  store prices only. Your lists, bills and notes stay on your phone.
- Store websites have their own terms of use. This is built for one
  person's shopping list at a slow pace; keep it that way.

### One-off lookups by search

For products you have not linked: `node tools\fetch-prices.mjs larder-backup.json`,
then **More -> Load prices** in the app to check each match before saving.

## Use it

**Live at https://nickmj88.github.io/larder/**. Open it on your phone and
choose **Add to Home Screen**. It works offline after the first visit.

Every push to `main` runs the tests and redeploys (`.github/workflows/pages.yml`).

To run it locally instead:

```bash
npm start            # serves app/ at http://localhost:8080
```

Your data stays on that device, in the browser. Use **More → Save backup**
now and then; **Load backup** restores it on a new phone.

## Features

- Shopping list with per-store totals, cheapest store, A-Z / Z-A sort, tick off
- Split by store: cheapest store for each item, per-store lists, savings
- Price book with specials; watch list (unlimited)
- Fridge & pantry with use-by dates
- Recipes and a weekly meal plan; adds missing ingredients to the list
- To-do lists, other lists and notes (unlimited)
- Bills and subscriptions: due dates, repeats, monthly subscription total
- Rename or add stores (IGA, Costco, the local market…)

## Tests

```bash
npm test                                   # store logic
npm start & BASE=http://localhost:8080/ node tests/e2e.cjs   # click-through (needs Playwright)
```
