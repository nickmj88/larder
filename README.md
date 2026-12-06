# Larder

A personal, non-commercial rebuild of the WiseList idea, without the paywall: a grocery list
that compares stores, a meal planner, to-do lists and notes, and a bills
tracker. Everything WiseList+ charges for is just on.

Built with the Replica skills. The plan is in `replica/`: `recon.md`,
`features.csv`, `architecture.md`, `design/`, `build-log.md`.

## Prices

Larder keeps a **price book**: the price of each product at each store.
You can type prices in by hand (tap any item), or fetch them:

### Fetching prices from the store websites

`tools/fetch-prices.mjs` runs on your own computer. It opens each store's
public search page in a visible browser, one page every 4 seconds, for the
products in your price book only, and reads the first result's name and
price. It does not disguise itself or get around blocks: if a store blocks
it, it skips that store and says so.

```bash
npm install playwright && npx playwright install chromium   # once
# In Larder: More -> Save backup, then:
node tools/fetch-prices.mjs larder-backup-2026-12-06.json
node tools/fetch-prices.mjs larder-backup.json --only "milk,bread"   # a few items
```

It saves `larder-prices-<date>.json`. In Larder, **More -> Load prices**
shows every match with the old and new price. Matches whose name does not
look like your product are unticked and marked "Check". Only ticked rows
are saved.

Tips:
- Give products a clear name and size ("Full cream milk", "2 L"): that is
  the search.
- If a store changes its website and stops returning prices, fix its URL
  in `tools/stores.json`.
- Store websites have their own terms of use. Keep it to your own shopping
  list, at this pace.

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
