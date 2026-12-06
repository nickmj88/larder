import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../app/js/store.js';

const fresh = () => S.emptyState();
const product = (s, name, prices) => {
  const p = S.addProduct(s, { name });
  prices.forEach((c, i) => S.setPrice(s, p.id, s.stores[i].id, c));
  return p;
};

test('parseMoney', () => {
  assert.equal(S.parseMoney('3.5'), 350);
  assert.equal(S.parseMoney('$1,234.56'), 123456);
  assert.equal(S.parseMoney(''), null);
  assert.ok(Number.isNaN(S.parseMoney('abc')));
  assert.ok(Number.isNaN(S.parseMoney('1.234')));
  assert.equal(S.money(-150), '-$1.50');
});

test('adding the same product twice bumps quantity, names match case-insensitively', () => {
  const s = fresh();
  const p = S.addProduct(s, { name: 'Milk' });
  assert.equal(S.addProduct(s, { name: ' milk ' }).id, p.id);
  S.addToGrocery(s, p.id);
  S.addToGrocery(s, p.id);
  assert.equal(s.grocery.length, 1);
  assert.equal(s.grocery[0].qty, 2);
});

test('totals compare only items priced at every store', () => {
  const s = fresh();
  const a = product(s, 'A', [100, 200, 300]);
  const b = product(s, 'B', [500, null, 100]);
  S.addToGrocery(s, a.id, 2);
  S.addToGrocery(s, b.id);
  const t = S.totals(s);
  assert.equal(t.comparableCount, 1);
  assert.deepEqual(t.byStore.map((x) => x.comparable), [200, 400, 600]);
  assert.deepEqual(t.byStore.map((x) => x.full), [700, 400, 700]);
  assert.deepEqual(t.byStore.map((x) => x.unpriced), [0, 1, 0]);
  assert.equal(t.cheapest, 's1');
});

test('split puts each item at its cheapest store and reports honest savings', () => {
  const s = fresh();
  const a = product(s, 'A', [100, 200, 300]);
  const b = product(s, 'B', [500, 400, 100]);
  const c = product(s, 'C', [null, null, null]);
  [a, b, c].forEach((p) => S.addToGrocery(s, p.id));
  const sp = S.split(s);
  assert.equal(sp.anywhere.length, 1);
  assert.deepEqual(sp.groups.map((g) => [g.store.id, g.total]), [['s1', 100], ['s3', 100]]);
  // best single store over comparable items: s1 600, s2 600, s3 400 -> 400; split 200
  assert.equal(sp.savings, 200);
  assert.equal(sp.storesUsed, 2);
});

test('no savings when one store is cheapest for everything', () => {
  const s = fresh();
  S.addToGrocery(s, product(s, 'A', [100, 200, 300]).id);
  S.addToGrocery(s, product(s, 'B', [100, 200, 300]).id);
  assert.equal(S.split(s).savings, 0);
});

test('sort and ticked items sink', () => {
  const s = fresh();
  ['Cheese', 'apples', 'Bread'].forEach((n) => S.addToGrocery(s, S.addProduct(s, { name: n }).id));
  s.sort = 'az';
  assert.deepEqual(S.groceryRows(s).map((r) => r.product.name), ['apples', 'Bread', 'Cheese']);
  S.toggleChecked(s, S.groceryRows(s)[0].id);
  assert.deepEqual(S.groceryRows(s).map((r) => r.product.name), ['Bread', 'Cheese', 'apples']);
  s.sort = 'za';
  assert.equal(S.groceryRows(s)[0].product.name, 'Cheese');
});

test('month arithmetic clamps and keeps the anchor day', () => {
  assert.equal(S.addMonths('2026-01-31', 1, 31), '2026-02-28');
  assert.equal(S.addMonths('2026-02-28', 1, 31), '2026-03-31');
  assert.equal(S.addMonths('2028-01-31', 1, 31), '2028-02-29');
  assert.equal(S.addMonths('2026-11-15', 3, 15), '2027-02-15');
  assert.equal(S.mondayOf('2026-12-06'), '2026-11-30'); // a Sunday
  assert.equal(S.mondayOf('2026-11-30'), '2026-11-30');
});

test('paying bills rolls repeats forward and marks one-offs paid', () => {
  const s = fresh();
  const m = S.addBill(s, { name: 'Gym', cents: 2000, due: '2026-01-31', repeat: 'monthly', subscription: true });
  S.payBill(s, m.id); assert.equal(m.due, '2026-02-28');
  S.payBill(s, m.id); assert.equal(m.due, '2026-03-31');
  const once = S.addBill(s, { name: 'Rego', cents: 80000, due: '2026-02-01' });
  S.payBill(s, once.id);
  assert.equal(once.paid, true);
  assert.equal(S.billStatus(once, '2026-03-01'), 'paid');
  assert.throws(() => S.addBill(s, { name: 'x', cents: NaN, due: '2026-01-01' }));
  assert.throws(() => S.addBill(s, { name: '', cents: 1, due: '2026-01-01' }));
});

test('bill summary and status', () => {
  const s = fresh();
  S.addBill(s, { name: 'Stream', cents: 1200, due: '2026-12-10', repeat: 'monthly', subscription: true });
  S.addBill(s, { name: 'Cloud', cents: 12000, due: '2027-06-01', repeat: 'yearly', subscription: true });
  S.addBill(s, { name: 'Water', cents: 9000, due: '2026-12-01', repeat: 'quarterly' });
  const sum = S.billsSummary(s, '2026-12-06');
  assert.equal(sum.subsMonthly, 2200);
  assert.equal(sum.next30, 10200);
  assert.equal(sum.overdue, 1);
  assert.equal(sum.sorted[0].name, 'Water');
  assert.equal(S.billStatus(s.bills[0], '2026-12-06'), 'soon');
});

test('meal plan adds missing ingredients, skipping fridge and list', () => {
  const s = fresh();
  const r = S.addRecipe(s, { name: 'Tacos', ingredients: ['Mince', 'Tortillas', 'Cheese', 'mince', ' '] });
  assert.deepEqual(r.ingredients, ['Mince', 'Tortillas', 'Cheese', 'mince']);
  S.setPlan(s, '2026-12-08', 'dinner', r.id);
  S.setPlan(s, '2026-12-09', 'dinner', r.id);
  S.addFridge(s, { name: 'cheese' });
  S.addToGrocery(s, S.addProduct(s, { name: 'Tortillas' }).id);
  const added = S.addMissingToGrocery(s, '2026-12-07');
  assert.deepEqual(added, ['Mince']);
  assert.equal(s.grocery.length, 2);
  assert.deepEqual(S.addMissingToGrocery(s, '2026-12-07'), []);
});

test('deleting a recipe clears it from the plan', () => {
  const s = fresh();
  const r = S.addRecipe(s, { name: 'Soup', ingredients: ['Leek'] });
  S.setPlan(s, '2026-12-08', 'lunch', r.id);
  S.deleteRecipe(s, r.id);
  assert.deepEqual(s.plan, {});
});

test('recipe cost uses cheapest known price', () => {
  const s = fresh();
  product(s, 'Rice', [300, 250, null]);
  const r = S.addRecipe(s, { name: 'Rice bowl', ingredients: ['rice', 'Egg'] });
  assert.deepEqual(S.recipeCost(s, r), { cents: 250, unknown: 1 });
});

test('lists, notes and stores', () => {
  const s = fresh();
  const l = S.addList(s, { kind: 'todo', name: 'Jobs' });
  const it = S.addListItem(s, l.id, ' Mow ');
  assert.equal(it.text, 'Mow');
  assert.equal(S.addListItem(s, l.id, '  '), null);
  S.toggleListItem(s, l.id, it.id);
  assert.equal(l.items[0].done, true);
  S.addStore(s, 'IGA');
  assert.equal(s.stores.length, 4);
  const p = product(s, 'X', [1, 2, 3, 4]);
  S.removeStore(s, 's1');
  assert.equal(p.prices.s1, undefined);
  assert.throws(() => { S.removeStore(s, 's2'); S.removeStore(s, 's3'); S.removeStore(s, s.stores[0].id); });
});

test('load keeps unreadable data instead of throwing it away', () => {
  const mem = new Map([[S.KEY, '{not json']]);
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const { state, recovered } = S.load(storage);
  assert.equal(recovered, true);
  assert.equal(state.grocery.length, 0);
  assert.ok([...mem.keys()].some((k) => k.startsWith(S.KEY + ':unreadable:')));
});

test('export and import round trip; bad files rejected', () => {
  const s = S.seedState();
  const back = S.importJSON(S.exportJSON(s));
  assert.equal(back.products.length, s.products.length);
  assert.throws(() => S.importJSON('{"a":1}'), /not a Larder backup/);
});

test('seed data is consistent', () => {
  const s = S.seedState();
  assert.equal(s.sample, true);
  assert.ok(S.split(s).savings > 0);
  assert.equal(s.grocery.length, 5);
});

test('price file: maps by product and store name, flags unlikely matches, applies', () => {
  const s = S.emptyState();
  const milk = S.addProduct(s, { name: 'Full cream milk', unit: '2 L' });
  S.setPrice(s, milk.id, 's1', 350);
  const file = JSON.stringify({ kind: 'larder-prices', results: [
    { productId: milk.id, product: 'Full cream milk', store: 'coles', matched: 'Coles Full Cream Milk 2L', cents: 330, special: true },
    { productId: milk.id, product: 'Full cream milk', store: 'ALDI', matched: 'Lindt Chocolate', cents: 500 },
    { productId: 'gone', product: 'Nope', store: 'ALDI', matched: 'x', cents: 100 },
    { productId: milk.id, product: 'Full cream milk', store: 'IGA', matched: 'milk', cents: 100 },
  ], problems: ['Woolworths: blocked'] });
  const { rows, problems } = S.parsePriceFile(s, file);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].old, 350);
  assert.equal(rows[0].likely, true);
  assert.equal(rows[1].likely, false);
  assert.deepEqual(problems, ['Woolworths: blocked']);
  S.applyFetchedPrices(s, [rows[0]]);
  assert.deepEqual([milk.prices.s1.cents, milk.prices.s1.special, milk.prices.s3], [330, true, undefined]);
  assert.throws(() => S.parsePriceFile(s, '{"results":[]}'), /not a Larder price file/);
});

test('weekly feed: adds products, updates prices, keeps newer typed prices, applies once', () => {
  const s = S.emptyState();
  const milk = S.addProduct(s, { name: 'Full cream milk' });
  S.setPrice(s, milk.id, 's2', 999);
  milk.prices.s2.updatedAt = '2026-12-10'; // typed after the feed was read
  S.setPrice(s, milk.id, 's1', 400);
  milk.prices.s1.updatedAt = '2026-12-01';
  const feed = { kind: 'larder-feed', updatedAt: '2026-12-09T00:10:00Z', problems: ['x'], products: [
    { name: 'full cream milk', unit: '2 L', prices: { Coles: { cents: 330, special: true, at: '2026-12-09T00:10:00Z', url: 'u' }, Woolworths: { cents: 310, at: '2026-12-09T00:10:00Z' }, IGA: { cents: 1 } } },
    { name: 'Bananas', unit: '1 kg', prices: { ALDI: { cents: 349, at: '2026-12-09T00:10:00Z' }, Coles: { cents: 0 } } },
  ] };
  const r = S.applyFeed(s, feed);
  assert.deepEqual(r, { updated: 2, added: 1 });
  assert.deepEqual([milk.prices.s1.cents, milk.prices.s1.special, milk.prices.s1.source], [330, true, 'feed']);
  assert.equal(milk.prices.s2.cents, 999);
  assert.equal(milk.unit, '2 L');
  assert.equal(S.findProductByName(s, 'bananas').prices.s3.cents, 349);
  assert.equal(s.feedProblems, 1);
  assert.equal(S.applyFeed(s, feed), null);
  // next week's feed overrides the old feed price
  const next = { ...feed, updatedAt: '2026-12-16T00:10:00Z', products: [{ name: 'Full cream milk', prices: { Coles: { cents: 350, at: '2026-12-16T00:10:00Z' }, Woolworths: { cents: 320, at: '2026-12-16T00:10:00Z' } } }] };
  S.applyFeed(s, next);
  assert.deepEqual([milk.prices.s1.cents, milk.prices.s2.cents], [350, 320]);
  assert.equal(S.applyFeed(s, { kind: 'nope' }), null);
});
