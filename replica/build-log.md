# Build log

| ID | date | status | missing / notes |
| --- | --- | --- | --- |
| shell | 2026-12-06 | done | hash router, tab bar, sheet, toast, tokens, seed data, PWA + offline cache |
| S02 Grocery list | 2026-12-06 | done | per-store totals over comparable items, cheapest highlighted, sort, tick, copy/share |
| S03 Add / search | 2026-12-06 | done | inline suggestions from the price book; new names create a product |
| S04 Product | 2026-12-06 | done | price per store, special flag, quantity, watch toggle, validation |
| S05/S06 Split by store | 2026-12-06 | done | per-store lists to tick off; savings counted on comparable items only |
| S07 Watch list | 2026-12-06 | done | unlimited; specials float to the top |
| S08 Fridge | 2026-12-06 | done | use-by badges; meal plans skip what is here |
| S09 Meal plan | 2026-12-06 | done | week grid, dinners or all meals, cost estimate, add missing to list |
| S10 Recipes | 2026-12-06 | done | own recipes; no built-in library (out of scope) |
| S11-S13 Lists, to-dos, notes | 2026-12-06 | done | unlimited |
| S14 Bills | 2026-12-06 | done | repeats with month-end clamping, subscriptions per month/year, overdue/soon |
| S15 Paywall | - | dropped | by design |
| S16 More | 2026-12-06 | done | rename/add/remove stores, backup save/load, price book, start empty |

Harder than it looked: live supermarket prices. There is no public price API
from Coles, Woolworths or ALDI, so prices are yours to enter. Everything else
in the comparison (totals, cheapest store, split) runs on that price book.

Bugs found and fixed during the click-through: tab icons invisible, a double
render after navigation that could drop the first thing typed, icons
squashed in banners, chips too wide on a phone, 21 dropdowns on the meal plan.

Checks: 16 unit tests (`npm test`), a Playwright click-through of every flow
at 390px and 1440px with zero console errors (`tests/e2e.cjs`), contrast
report 19 pairs, 0 AA failures.

## 2026-12-06: price fetching

Added `tools/fetch-prices.mjs` (personal use, run on your own computer) and
More -> Load prices with a review sheet. Polite by design: visible browser,
4 s between pages, only your products, no stealth, stops for a store that
blocks it. Tested against local mock pages (plain HTML, shadow DOM, blocked).
**Not tested against the real Coles, Woolworths or ALDI sites**: this
environment cannot reach them. Expect to adjust `tools/stores.json` on the
first run.
