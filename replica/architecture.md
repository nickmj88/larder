# Architecture: WiseList rebuild (personal use)

## Stack

The default stack (Next.js, Postgres, Stripe, auth) is wrong here: one user,
no payments, the goal is to spend nothing. So:

| layer | choice | why |
| --- | --- | --- |
| app | static PWA: HTML + vanilla JS modules, no build step | opens from any static host or a file server; nothing to maintain |
| styling | one CSS file with tokens from replica-design | no toolchain |
| mobile | same PWA, "Add to Home Screen", offline via service worker | no app store, no developer fee |
| database | browser `localStorage`, one JSON document, versioned | one user; data never leaves the phone |
| backup | export/import JSON file | fixes the "lost my list after an update" complaint |
| auth | none | single user, single device |
| payments | none | paywall removed by design |
| hosting | GitHub Pages, Netlify or Cloudflare Pages free tier | $0 |

If sync across devices is wanted later: Supabase free tier with the SQL in
`schema.sql`, row level security on `user_id`.

## Schema (local document, v1)

```js
{
  version: 1,
  stores:   [{ id, name, colour }],                        // default Coles, Woolworths, ALDI
  products: [{ id, name, unit, category,
               prices: { [storeId]: { cents, special, updatedAt } } }],
  grocery:  [{ id, productId, qty, checked }],            // the one grocery list
  watch:    [productId],
  fridge:   [{ id, name, qty, expires }],
  recipes:  [{ id, name, serves, ingredients: [{ name, productId? }], method }],
  plan:     { [isoDate]: { dinner?: recipeId, lunch?: recipeId } },
  bills:    [{ id, name, cents, due, repeat, subscription, paidUntil }],
  lists:    [{ id, kind: 'todo'|'custom'|'note', name, items: [{id,text,done}], body }]
}
```

Money is integer cents (AUD). Dates are local ISO dates (`YYYY-MM-DD`): bills
and meal plans are calendar days, not instants. All ids are
`crypto.randomUUID()`. The Postgres version is in `schema.sql`.

## API

No server. The "API" is the store module (`js/store.js`):

| function | does | flow |
| --- | --- | --- |
| `addProduct / setPrice` | price book | F01 |
| `addToGrocery / setQty / toggleChecked / removeGrocery` | list | F01 |
| `totals()` | per-store total, comparable-only total, cheapest store | F01 |
| `split()` | cheapest store per item, grouped, savings vs best single store | F02 |
| `toggleWatch` | watch list | F03 |
| `addRecipe / setPlan / addMissingToGrocery(week)` | meals | F04 |
| `addBill / payBill / billsSummary()` | bills | F05 |
| `addList / addListItem / toggleListItem / setNote` | lists | F06 |
| `exportJSON / importJSON` | backup | - |

## Parts that bite

- **Partial prices.** An item priced at only one store. Totals show two
  numbers like the original: "comparable" (items priced at every store) and
  the full total with "n unpriced" per store. Split puts an item in the
  cheapest store that has a price; items with no price go to "Anywhere".
- **Split savings honesty.** Savings = best single-store total over
  comparable items minus split total over the same items.
- **Recurring bills and months.** "Monthly on the 31st" clamps to the last
  day of short months.
- **Offline and data loss.** Write on every change, keep a schema `version`
  and migrate forward; never reset on parse error, keep the bad copy under
  another key.
- **Storage limit.** localStorage is ~5 MB; this data is kilobytes.

## Build order

1. **Vertical slice:** price book + grocery list + per-store totals
   (S02, S03, S04).
2. **Must-haves:** split by store and shopping mode (S05, S06), meal plan and
   recipes (S09, S10), bills (S14), to-do lists (S11, S12).
3. **Should-haves:** watch list (S07), fridge (S08), notes (S13), sort,
   specials, custom lists.
4. **Could-haves:** export/import, share as text, PWA install, meal cost.
