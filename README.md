# Larder

A personal rebuild of the WiseList idea, without the paywall: a grocery list
that compares stores, a meal planner, to-do lists and notes, and a bills
tracker. Everything WiseList+ charges for is just on.

Built with the Replica skills. The plan is in `replica/`: `recon.md`,
`features.csv`, `architecture.md`, `design/`, `build-log.md`.

## The one big difference

WiseList pulls live Coles, Woolworths and ALDI prices. None of those
supermarkets has a public price API, and scraping their sites breaks their
terms, so Larder uses **your own price book**: tap an item and type the
shelf price at each store (from the catalogue, the app, or a receipt). It
remembers them, and the totals, cheapest store and split-by-store all work
from those. A few minutes of entering your usual 20-30 items covers most
weekly shops.

## Use it

Open it on your phone:

```bash
npm start            # serves app/ at http://localhost:8080
```

Or put the `app/` folder on any free static host (GitHub Pages, Netlify,
Cloudflare Pages), open it on your phone, and choose **Add to Home Screen**.
It works offline after the first visit.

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
