// Larder data layer. Pure functions over one state object, plus a tiny
// persistence wrapper. No DOM here, so it runs in Node for tests.

export const VERSION = 1;
export const KEY = 'larder:v1';

export const uid = () =>
  (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

// ---------- money and dates ----------

export function parseMoney(input) {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[$,\s]/g, '');
  if (s === '') return null;
  if (!/^\d*(\.\d{0,2})?$/.test(s) || s === '.') return NaN;
  return Math.round(parseFloat(s) * 100);
}

export const money = (cents) =>
  (cents < 0 ? '-$' : '$') + (Math.abs(cents) / 100).toFixed(2);

export function todayISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

// Adds months, clamping the day to the end of short months, keeping the
// original day-of-month as the anchor (31 Jan -> 28 Feb -> 31 Mar).
export function addMonths(iso, n, anchorDay) {
  const [y, m, d] = iso.split('-').map(Number);
  const day = anchorDay || d;
  const target = new Date(y, m - 1 + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return todayISO(target);
}

export function mondayOf(iso) {
  const d = fromISO(iso);
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return todayISO(d);
}

export const daysBetween = (a, b) =>
  Math.round((fromISO(b) - fromISO(a)) / 86400000);

// ---------- state ----------

export function emptyState() {
  return {
    version: VERSION,
    stores: [
      { id: 's1', name: 'Coles', colour: 'store-1' },
      { id: 's2', name: 'Woolworths', colour: 'store-2' },
      { id: 's3', name: 'ALDI', colour: 'store-3' },
    ],
    products: [],
    grocery: [],
    sort: 'added',
    allMeals: false,
    watch: [],
    fridge: [],
    recipes: [],
    plan: {},
    bills: [],
    lists: [],
    sample: false,
  };
}

export function seedState() {
  const s = emptyState();
  s.sample = true;
  const add = (name, unit, prices, special) => {
    const p = addProduct(s, { name, unit });
    prices.forEach((c, i) => {
      if (c != null) setPrice(s, p.id, s.stores[i].id, c, special === i);
    });
    return p;
  };
  const milk = add('Full cream milk', '2 L', [350, 350, 299]);
  const bread = add('Wholemeal bread', '700 g', [400, 380, 229]);
  const eggs = add('Free range eggs', '12 pack', [690, 650, 549]);
  const pasta = add('Spaghetti', '500 g', [180, 150, 99]);
  const sauce = add('Pasta sauce', '500 g', [450, 300, 389], 1);
  add('Bananas', '1 kg', [400, 390, 349]);
  const mince = add('Beef mince', '500 g', [700, 750, 649]);
  const cheese = add('Grated cheese', '250 g', [550, 600, 399]);
  [milk, bread, eggs, pasta, sauce].forEach((p) => addToGrocery(s, p.id));
  s.watch.push(sauce.id);
  const bol = addRecipe(s, {
    name: 'Spaghetti bolognese',
    serves: 4,
    ingredients: ['Spaghetti', 'Beef mince', 'Pasta sauce', 'Grated cheese', 'Brown onion'],
    method: 'Brown the mince with the onion, add the sauce, simmer 15 min. Serve over spaghetti with cheese.',
  });
  setPlan(s, todayISO(), 'dinner', bol.id);
  s.fridge.push({ id: uid(), name: 'Grated cheese', qty: '1', expires: '' });
  addBill(s, { name: 'Phone plan', cents: 3500, due: addDays(todayISO(), 5), repeat: 'monthly', subscription: true });
  addBill(s, { name: 'Electricity', cents: 31000, due: addDays(todayISO(), 20), repeat: 'quarterly', subscription: false });
  const todo = addList(s, { kind: 'todo', name: 'This week' });
  addListItem(s, todo.id, 'Return library books');
  addListItem(s, todo.id, 'Book car service');
  void mince; void cheese;
  return s;
}

// Forward migrations. Add a case per version bump; never drop user data.
export function migrate(raw) {
  const s = { ...emptyState(), ...raw };
  s.version = VERSION;
  return s;
}

// ---------- persistence ----------

export function load(storage) {
  const raw = storage.getItem(KEY);
  if (!raw) return { state: seedState(), recovered: false };
  try {
    return { state: migrate(JSON.parse(raw)), recovered: false };
  } catch {
    // Never throw the user's data away: park the unreadable copy.
    storage.setItem(KEY + ':unreadable:' + Date.now(), raw);
    return { state: emptyState(), recovered: true };
  }
}

export function save(storage, state) {
  storage.setItem(KEY, JSON.stringify(state));
}

export function exportJSON(state) {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.stores)) {
    throw new Error('That file is not a Larder backup.');
  }
  return migrate(parsed);
}

// ---------- products and prices ----------

const norm = (s) => String(s || '').trim().toLowerCase();

export const findProductByName = (s, name) =>
  s.products.find((p) => norm(p.name) === norm(name));

export const getProduct = (s, id) => s.products.find((p) => p.id === id);

export function addProduct(s, { name, unit = '', category = '' }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give it a name.');
  const existing = findProductByName(s, clean);
  if (existing) return existing;
  const p = { id: uid(), name: clean, unit, category, prices: {} };
  s.products.push(p);
  return p;
}

export function updateProduct(s, id, patch) {
  const p = getProduct(s, id);
  if (!p) return;
  if (patch.name !== undefined) {
    const clean = String(patch.name).trim();
    if (clean) p.name = clean;
  }
  if (patch.unit !== undefined) p.unit = patch.unit;
}

export function setPrice(s, productId, storeId, cents, special = false) {
  const p = getProduct(s, productId);
  if (!p) return;
  if (cents === null || cents === undefined || Number.isNaN(cents)) {
    delete p.prices[storeId];
  } else {
    p.prices[storeId] = { cents, special: !!special, updatedAt: todayISO() };
  }
}

export function deleteProduct(s, id) {
  s.products = s.products.filter((p) => p.id !== id);
  s.grocery = s.grocery.filter((g) => g.productId !== id);
  s.watch = s.watch.filter((w) => w !== id);
}

export function priceAt(p, storeId) {
  const e = p && p.prices[storeId];
  return e ? e.cents : null;
}

export function cheapestFor(s, p) {
  let best = null;
  for (const st of s.stores) {
    const c = priceAt(p, st.id);
    if (c !== null && (best === null || c < best.cents)) best = { storeId: st.id, cents: c };
  }
  return best;
}

export const onSpecial = (p) => Object.values(p.prices).some((e) => e.special);

export function searchProducts(s, q) {
  const n = norm(q);
  if (!n) return [];
  return s.products
    .filter((p) => norm(p.name).includes(n))
    .sort((a, b) => norm(a.name).indexOf(n) - norm(b.name).indexOf(n) || a.name.localeCompare(b.name))
    .slice(0, 8);
}

// ---------- grocery list ----------

export function addToGrocery(s, productId, qty = 1) {
  const existing = s.grocery.find((g) => g.productId === productId);
  if (existing) {
    existing.qty += qty;
    existing.checked = false;
    return existing;
  }
  const g = { id: uid(), productId, qty, checked: false, addedAt: Date.now() };
  s.grocery.push(g);
  return g;
}

export function setQty(s, itemId, qty) {
  const g = s.grocery.find((x) => x.id === itemId);
  if (g) g.qty = Math.max(1, Math.min(99, Math.round(qty) || 1));
}

export function toggleChecked(s, itemId) {
  const g = s.grocery.find((x) => x.id === itemId);
  if (g) g.checked = !g.checked;
}

export function removeGrocery(s, itemId) {
  s.grocery = s.grocery.filter((x) => x.id !== itemId);
}

export function clearChecked(s) {
  s.grocery = s.grocery.filter((x) => !x.checked);
}

export function groceryRows(s) {
  const rows = s.grocery
    .map((g) => ({ ...g, product: getProduct(s, g.productId) }))
    .filter((r) => r.product);
  if (s.sort === 'az') rows.sort((a, b) => a.product.name.localeCompare(b.product.name));
  else if (s.sort === 'za') rows.sort((a, b) => b.product.name.localeCompare(a.product.name));
  else rows.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
  // Ticked items sink to the bottom, as on a paper list.
  return [...rows.filter((r) => !r.checked), ...rows.filter((r) => r.checked)];
}

// Per-store totals. "comparable" only counts items priced at every store,
// so the numbers can be compared fairly; "full" counts whatever is priced.
export function totals(s) {
  const rows = groceryRows(s);
  const comparableRows = rows.filter((r) => s.stores.every((st) => priceAt(r.product, st.id) !== null));
  const byStore = s.stores.map((st) => {
    let full = 0, unpriced = 0, comparable = 0;
    for (const r of rows) {
      const c = priceAt(r.product, st.id);
      if (c === null) unpriced++;
      else full += c * r.qty;
    }
    for (const r of comparableRows) comparable += priceAt(r.product, st.id) * r.qty;
    return { store: st, full, unpriced, comparable };
  });
  let cheapest = null;
  if (comparableRows.length && s.stores.length > 1) {
    cheapest = byStore.reduce((a, b) => (b.comparable < a.comparable ? b : a)).store.id;
  }
  return { byStore, comparableCount: comparableRows.length, itemCount: rows.length, cheapest };
}

// Cheapest store per item. Items with no price anywhere go to "anywhere".
export function split(s) {
  const rows = groceryRows(s);
  const groups = new Map(s.stores.map((st) => [st.id, { store: st, rows: [], total: 0 }]));
  const anywhere = [];
  for (const r of rows) {
    const best = cheapestFor(s, r.product);
    if (!best) { anywhere.push(r); continue; }
    const g = groups.get(best.storeId);
    g.rows.push({ ...r, cents: best.cents });
    g.total += best.cents * r.qty;
  }
  // Savings compares like with like: comparable items only.
  const t = totals(s);
  let savings = 0;
  if (t.comparableCount && s.stores.length > 1) {
    const comparableRows = rows.filter((r) => s.stores.every((st) => priceAt(r.product, st.id) !== null));
    const splitCost = comparableRows.reduce((sum, r) => sum + cheapestFor(s, r.product).cents * r.qty, 0);
    const bestSingle = Math.min(...t.byStore.map((b) => b.comparable));
    savings = bestSingle - splitCost;
  }
  const storesUsed = [...groups.values()].filter((g) => g.rows.length).length;
  return { groups: [...groups.values()].filter((g) => g.rows.length), anywhere, savings, storesUsed };
}

export function shareText(s) {
  const lines = groceryRows(s).filter((r) => !r.checked).map((r) =>
    `- ${r.qty > 1 ? r.qty + ' x ' : ''}${r.product.name}${r.product.unit ? ' (' + r.product.unit + ')' : ''}`);
  return 'Shopping list\n' + lines.join('\n');
}

// ---------- watch list ----------

export function toggleWatch(s, productId) {
  if (s.watch.includes(productId)) s.watch = s.watch.filter((w) => w !== productId);
  else s.watch.push(productId);
}

// ---------- fridge ----------

export function addFridge(s, { name, qty = '', expires = '' }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give it a name.');
  const f = { id: uid(), name: clean, qty, expires };
  s.fridge.push(f);
  return f;
}

export function removeFridge(s, id) {
  s.fridge = s.fridge.filter((f) => f.id !== id);
}

export const inFridge = (s, name) => s.fridge.some((f) => norm(f.name) === norm(name));

// ---------- recipes and meal plan ----------

export const MEALS = ['breakfast', 'lunch', 'dinner'];

export function addRecipe(s, { name, serves = 4, ingredients = [], method = '' }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give the recipe a name.');
  const r = { id: uid(), name: clean, serves, ingredients: cleanIngredients(ingredients), method };
  s.recipes.push(r);
  return r;
}

export function cleanIngredients(list) {
  return list.map((x) => String(x).trim()).filter(Boolean);
}

export function updateRecipe(s, id, patch) {
  const r = s.recipes.find((x) => x.id === id);
  if (!r) return;
  if (patch.name !== undefined && String(patch.name).trim()) r.name = String(patch.name).trim();
  if (patch.serves !== undefined) r.serves = Math.max(1, parseInt(patch.serves, 10) || 1);
  if (patch.ingredients !== undefined) r.ingredients = cleanIngredients(patch.ingredients);
  if (patch.method !== undefined) r.method = patch.method;
}

export function deleteRecipe(s, id) {
  s.recipes = s.recipes.filter((r) => r.id !== id);
  for (const day of Object.keys(s.plan)) {
    for (const m of MEALS) if (s.plan[day][m] === id) delete s.plan[day][m];
    if (!Object.keys(s.plan[day]).length) delete s.plan[day];
  }
}

export function setPlan(s, iso, meal, recipeId) {
  if (!s.plan[iso]) s.plan[iso] = {};
  if (recipeId) s.plan[iso][meal] = recipeId;
  else delete s.plan[iso][meal];
  if (!Object.keys(s.plan[iso]).length) delete s.plan[iso];
}

export function weekDays(weekStart) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function recipesInWeek(s, weekStart) {
  const out = [];
  for (const d of weekDays(weekStart)) {
    for (const m of MEALS) {
      const id = s.plan[d] && s.plan[d][m];
      const r = id && s.recipes.find((x) => x.id === id);
      if (r) out.push(r);
    }
  }
  return out;
}

// Estimated cost: cheapest known price for each ingredient that matches a product.
export function recipeCost(s, r) {
  let cents = 0, unknown = 0;
  for (const ing of r.ingredients) {
    const p = findProductByName(s, ing);
    const best = p && cheapestFor(s, p);
    if (best) cents += best.cents; else unknown++;
  }
  return { cents, unknown };
}

// Adds every ingredient for the week that is not in the fridge or already
// on the list. Returns the names added.
export function addMissingToGrocery(s, weekStart) {
  const added = [];
  const seen = new Set();
  for (const r of recipesInWeek(s, weekStart)) {
    for (const ing of r.ingredients) {
      const key = norm(ing);
      if (seen.has(key)) continue;
      seen.add(key);
      if (inFridge(s, ing)) continue;
      const p = addProduct(s, { name: ing });
      if (s.grocery.some((g) => g.productId === p.id && !g.checked)) continue;
      addToGrocery(s, p.id);
      added.push(p.name);
    }
  }
  return added;
}

// ---------- bills ----------

export const REPEATS = ['none', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'];
const PER_MONTH = { weekly: 52 / 12, fortnightly: 26 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, none: 0 };

export function addBill(s, { name, cents, due, repeat = 'none', subscription = false }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give the bill a name.');
  if (!Number.isFinite(cents) || cents < 0) throw new Error('Enter an amount like 45.50.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due || '')) throw new Error('Pick a due date.');
  if (!REPEATS.includes(repeat)) repeat = 'none';
  const b = { id: uid(), name: clean, cents, due, anchorDay: Number(due.slice(8)), repeat, subscription: !!subscription, paid: false };
  s.bills.push(b);
  return b;
}

export function updateBill(s, id, patch) {
  const b = s.bills.find((x) => x.id === id);
  if (!b) return;
  Object.assign(b, patch);
  if (patch.due) b.anchorDay = Number(patch.due.slice(8));
}

export function deleteBill(s, id) {
  s.bills = s.bills.filter((b) => b.id !== id);
}

export function nextDue(b) {
  switch (b.repeat) {
    case 'weekly': return addDays(b.due, 7);
    case 'fortnightly': return addDays(b.due, 14);
    case 'monthly': return addMonths(b.due, 1, b.anchorDay);
    case 'quarterly': return addMonths(b.due, 3, b.anchorDay);
    case 'yearly': return addMonths(b.due, 12, b.anchorDay);
    default: return null;
  }
}

// Paying a repeating bill rolls it to the next due date; a one-off is marked paid.
export function payBill(s, id) {
  const b = s.bills.find((x) => x.id === id);
  if (!b) return;
  const next = nextDue(b);
  if (next) b.due = next;
  else b.paid = true;
}

export function billStatus(b, today = todayISO()) {
  if (b.paid) return 'paid';
  const d = daysBetween(today, b.due);
  if (d < 0) return 'overdue';
  if (d <= 7) return 'soon';
  return 'later';
}

export function billsSummary(s, today = todayISO()) {
  const open = s.bills.filter((b) => !b.paid);
  const next30 = open.filter((b) => daysBetween(today, b.due) <= 30).reduce((a, b) => a + b.cents, 0);
  const subs = s.bills.filter((b) => b.subscription && !b.paid);
  const subsMonthly = Math.round(subs.reduce((a, b) => a + b.cents * PER_MONTH[b.repeat], 0));
  const overdue = open.filter((b) => billStatus(b, today) === 'overdue').length;
  const sorted = [...s.bills].sort((a, b) => (a.paid - b.paid) || a.due.localeCompare(b.due));
  return { next30, subsMonthly, subsYearly: subsMonthly * 12, overdue, sorted, subCount: subs.length };
}

// ---------- lists and notes ----------

export function addList(s, { kind = 'todo', name }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give the list a name.');
  const l = { id: uid(), kind, name: clean, items: [], body: '' };
  s.lists.push(l);
  return l;
}

export function renameList(s, id, name) {
  const l = s.lists.find((x) => x.id === id);
  if (l && String(name).trim()) l.name = String(name).trim();
}

export function deleteList(s, id) {
  s.lists = s.lists.filter((l) => l.id !== id);
}

export function addListItem(s, listId, text) {
  const l = s.lists.find((x) => x.id === listId);
  const clean = String(text || '').trim();
  if (!l || !clean) return null;
  const it = { id: uid(), text: clean, done: false };
  l.items.push(it);
  return it;
}

export function toggleListItem(s, listId, itemId) {
  const l = s.lists.find((x) => x.id === listId);
  const it = l && l.items.find((x) => x.id === itemId);
  if (it) it.done = !it.done;
}

export function removeListItem(s, listId, itemId) {
  const l = s.lists.find((x) => x.id === listId);
  if (l) l.items = l.items.filter((x) => x.id !== itemId);
}

export function setNote(s, listId, body) {
  const l = s.lists.find((x) => x.id === listId);
  if (l) l.body = body;
}

// ---------- stores ----------

export function renameStore(s, id, name) {
  const st = s.stores.find((x) => x.id === id);
  if (st && String(name).trim()) st.name = String(name).trim();
}

export function addStore(s, name) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give the store a name.');
  const colours = ['store-1', 'store-2', 'store-3'];
  const st = { id: uid(), name: clean, colour: colours[s.stores.length % 3] };
  s.stores.push(st);
  return st;
}

export function removeStore(s, id) {
  if (s.stores.length <= 1) throw new Error('Keep at least one store.');
  s.stores = s.stores.filter((x) => x.id !== id);
  for (const p of s.products) delete p.prices[id];
}

export function clearSample(s) {
  const fresh = emptyState();
  Object.keys(s).forEach((k) => delete s[k]);
  Object.assign(s, fresh);
}

// ---------- fetched prices (from tools/fetch-prices.mjs) ----------

export function parsePriceFile(s, text) {
  const data = JSON.parse(text);
  if (!data || data.kind !== 'larder-prices' || !Array.isArray(data.results)) {
    throw new Error('That file is not a Larder price file.');
  }
  const words = (t) => new Set(norm(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  const rows = [];
  for (const r of data.results) {
    const p = getProduct(s, r.productId) || findProductByName(s, r.product);
    const st = s.stores.find((x) => norm(x.name) === norm(r.store));
    if (!p || !st || !Number.isInteger(r.cents) || r.cents <= 0) continue;
    const pw = words(p.name);
    const overlap = [...words(r.matched)].filter((w) => pw.has(w)).length;
    rows.push({
      productId: p.id, product: p.name, storeId: st.id, store: st.name,
      matched: String(r.matched || ''), cents: r.cents, special: !!r.special,
      old: priceAt(p, st.id), likely: overlap > 0 || pw.size === 0,
    });
  }
  return { rows, problems: Array.isArray(data.problems) ? data.problems : [], fetchedAt: data.fetchedAt || '' };
}

export function applyFetchedPrices(s, rows) {
  for (const r of rows) setPrice(s, r.productId, r.storeId, r.cents, r.special);
  return rows.length;
}

// ---------- weekly price feed (app/prices.json, written by tools/refresh.mjs) ----------

// Applies the feed to the price book. A price you typed after the feed was
// read is kept until a newer feed arrives. Returns null when already applied.
export function applyFeed(s, feed) {
  if (!feed || feed.kind !== 'larder-feed' || !Array.isArray(feed.products) || !feed.updatedAt) return null;
  if (s.feedAt === feed.updatedAt) return null;
  let updated = 0, added = 0;
  for (const fp of feed.products) {
    if (!fp || !String(fp.name || '').trim()) continue;
    let p = findProductByName(s, fp.name);
    if (!p) { p = addProduct(s, { name: fp.name, unit: fp.unit || '' }); added++; }
    if (!p.unit && fp.unit) p.unit = fp.unit;
    for (const [storeName, e] of Object.entries(fp.prices || {})) {
      const st = s.stores.find((x) => norm(x.name) === norm(storeName));
      if (!st || !e || !Number.isInteger(e.cents) || e.cents <= 0) continue;
      const day = String(e.at || feed.updatedAt).slice(0, 10);
      const cur = p.prices[st.id];
      if (cur && cur.source !== 'feed' && cur.updatedAt > day) continue;
      p.prices[st.id] = { cents: e.cents, special: !!e.special, updatedAt: day, source: 'feed', url: e.url || '' };
      updated++;
    }
  }
  s.feedAt = feed.updatedAt;
  s.feedProblems = Array.isArray(feed.problems) ? feed.problems.length : 0;
  return { updated, added };
}
