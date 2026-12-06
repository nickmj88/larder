# Recon map: WiseList (iOS + Android, with web marketing site)

Scope: the core loop (grocery list with per-store price comparison and
cheapest-split), plus the lighter "life organiser" lists: watch list, fridge
list, meal plans, bills/subscriptions, to-dos and notes.
For: one person's own use. Not commercial, not sold. Every WiseList+ paywall
is removed: unlimited lists, unlimited meal plans, unlimited watch list, split
by store for free.
Date: 2026-12-06

## How this was gathered

wiselist.app and apps.apple.com are blocked by this session's network, so
the map is built from search-engine excerpts of the public help pages, FAQ
and store listings. No account was used, nothing was scraped, no app code or
network traffic was read. `screens/` is empty: no screenshots could be taken.
Confidence is marked per item; anything not stated by a source is a guess.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | marketing site | https://www.wiselist.app/ | Compare grocery prices in Australia and plan meals |
| 2 | FAQ | https://www.wiselist.app/faq/ | prices, lists, meal plans, bills; free limits |
| 3 | help center | https://www.wiselist.app/help/ | index |
| 4 | help: Split by Store | https://www.wiselist.app/help/what-is-the-smart-split-feature/ | WiseList+; per-store lists |
| 5 | help: totals | https://www.wiselist.app/help/total-amount-and-calculating-the-total-cost/ | totals count only items comparable at both stores |
| 6 | help: Fridge List | https://www.wiselist.app/help/how-to-use-fridge-list/ | what's at home, feeds meal plans |
| 7 | help: transfer to supermarket | https://www.wiselist.app/help/how-to-load-grocery-list-into-supermarket/ | send list to Coles/Woolworths cart (WiseList+) |
| 8 | help: getting started | https://www.wiselist.app/help/category/getting-started/how-to-use-wiselist/ | |
| 9 | App Store (AU) | https://apps.apple.com/au/app/wiselist/id1454099261 | WiseList Pty Ltd; ALDI added; A-Z/Z-A sort; Wallet passes |
| 10 | App Store reviews | https://apps.apple.com/au/app/wiselist/id1454099261?see-all=reviews&platform=iphone | crashes back to home screen, data lost after updates, meal planner inflexible |
| 11 | Google Play | https://play.google.com/store/apps/details?id=com.gy.wiselist&hl=en_AU | ~3.4 stars; prices sometimes not shown |
| 12 | third-party review | https://viraltalky.com/wiselist-app-review/ | conflicts with the FAQ in places; low weight |
| 13 | competitor comparison | https://alydo.app/blog/best-grocery-apps-2026 | WiseList+ price (written by a competitor) |

## Core loop

Build a grocery list, see what it costs at Coles, Woolworths and ALDI, and
shop the cheapest way (one store, or split across stores).

## Screens

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Home | app open | entry to Grocery, My Lists, Meal Plan; specials teaser | tab bar, cards | filled (guess: empty on first run) |
| S02 | Grocery list | Grocery -> List | the core list with per-store totals | item rows, store total chips, savings banner, sort | empty, filled, no comparable items ($0 total) |
| S03 | Product search / add | + on S02 | find a product and add it | search input, result rows with per-store price | empty, results, no results |
| S04 | Product detail | tap item | prices per store, special flag, watch toggle, qty | price table, stepper | on special, not sold at a store |
| S05 | Split by Store | savings prompt on S02 | cheapest store per item, separate lists | grouped list per store, savings total | hidden when one store is already cheapest |
| S06 | Shopping mode (per store list) | from S05 or S02 | tick off while in the aisle | checkbox rows | in progress, done |
| S07 | Watch List | Grocery -> Watch List | favourite products, show which are on special | product rows, special badge | empty, filled, limit reached (5 free) |
| S08 | Fridge List | My Lists -> Fridge | what is at home | item rows, expiry (guess) | empty, filled |
| S09 | Meal Plan | Meal Plan tab | a week of meals, add missing ingredients to list | 7-day grid, recipe cards, "add to list" | empty, generated, limit reached |
| S10 | Recipe detail | tap meal | ingredients with prices, method | ingredient list, totals | have / missing ingredients |
| S11 | My Lists | My Lists tab | to-do lists, notes, custom lists, Finance | list cards | 3 free limit |
| S12 | Custom list / to-do | tap a list | checklist | checkbox rows, add input | empty, filled |
| S13 | Notes | My Lists -> Notes | free-text notes | text editor | empty, filled |
| S14 | Bills (Finance) | My Lists -> Finance | bills with amount + due date, subscription running total | bill rows, total, due badge | empty, overdue (guess), filled |
| S15 | Paywall (WiseList+) | any gated action | upgrade | plan cards | **not cloned** |
| S16 | Settings / account | profile | sign in, stores, region | form rows | |

## Flows

```
F01 Price a weekly shop
    S02 -> S03 (search, add) x n -> S02 (see totals per store)
    happy path clicks: 2 per item + 0 to see totals
    edge: item not sold at a store, no comparable items, item on special

F02 Shop the cheapest split
    S02 -> savings banner -> S05 -> S06 per store
    happy path clicks: 2
    edge: already cheapest at one store (no banner)

F03 Watch a product for specials
    S04 -> watch toggle -> S07 shows special badge
    happy path clicks: 2
    edge: watch limit (removed in clone)

F04 Plan the week's meals
    S09 -> generate/pick -> S10 -> "add missing to list" -> S02
    happy path clicks: 3
    edge: ingredient already in fridge (S08), budget cap

F05 Track a bill
    S11 -> S14 -> add (name, amount, due, repeat) -> list with running total
    happy path clicks: 3

F06 Keep a to-do / custom list / note
    S11 -> new list -> S12 add items, tick off
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Tab bar | 4-5 tabs | active, inactive | all |
| Button | primary, secondary, ghost, danger | default, pressed, disabled | all |
| Item row | grocery, checklist, bill, product result | default, checked, on special | S02-S14 |
| Store price chip | Coles, Woolworths, ALDI, other | cheapest, not sold, on special | S02-S05, S07, S10 |
| Savings banner | split, mix-and-match | shown, hidden | S02 |
| Stepper (qty) | | min 1 | S02, S04 |
| Search input | | empty, typing, results | S03 |
| Sheet / modal | add item, add bill, edit | open, closed | most |
| Empty state | per screen | | all lists |
| Badge | special, due soon, overdue | | S07, S14 |

## Inferred data model

```
Store       id, name, colour
            evidence: S02 per-store totals, App Store note on ALDI
            confidence: high

Product     id, name, size/unit, category, barcode?
            evidence: S03, S04
            confidence: medium

Price       product_id, store_id, price, was_price, on_special, updated_at
            evidence: S02 totals, S07 specials
            confidence: medium (source is live supermarket data in the original)

GroceryItem id, list_id, product_id | free text, qty, checked
            evidence: S02, help "total amount"
            confidence: high

List        id, kind (grocery | todo | custom | fridge | notes), name, sort
            evidence: FAQ "3 lists free", My Lists
            confidence: medium

Recipe      id, name, servings, ingredients[], method
MealPlan    week_start, day -> recipe_id
            evidence: S09, FAQ meal plans
            confidence: medium

Bill        id, name, amount, due_date, repeat (none|weekly|monthly|yearly), is_subscription, paid
            evidence: FAQ "amount and due date together", subscriptions running total
            confidence: medium (repeat field is a guess)

WatchItem   product_id
            evidence: FAQ "watch 5 products free"
            confidence: high
```

Relationships: List 1-n GroceryItem, Product n-n Store via Price,
MealPlan n-1 Recipe, Recipe 1-n Ingredient -> Product (guess).

## Feature matrix

See `features.csv`. Must: 14, should: 9, could: 5, skip: 6.

## Out of scope (cannot or should not be cloned)

- **Live supermarket prices.** The original pulls Coles/Woolworths/ALDI
  catalogue prices. None of them offers a public price API, and scraping
  their sites breaks their terms. The clone uses prices you enter (from the
  shelf, a receipt or the catalogue), remembers them per store, and compares
  from your own price book. This is the biggest gap and it is honest.
- **Send list to Coles/Woolworths cart.** Partner integration, no public API.
  The clone exports the list as text to paste or share instead.
- **WiseList+ paywall and billing.** Removed by design.
- **Bill comparison partners** (energy, broadband, insurance, loans):
  affiliate deals.
- **Their recipe library and AI meal plans.** Content they own; the clone
  lets you save your own recipes and plans the week from them.
- **Apple Wallet passes.** Native-only.

## Size

Screens 15 (S15 dropped), flows 6, entities 9. Hard parts: price data
(replaced with a personal price book), split-by-store optimisation across
items with partial price coverage, offline-first storage that never loses a
list (a top complaint). Size: **S** as a local-first web app (PWA) with no
backend; M if sync across devices is added later.
