import * as S from './store.js';
import { icon } from './icons.js';

// ---------- state ----------

const loaded = S.load(localStorage);
let state = loaded.state;
if (!localStorage.getItem(S.KEY)) S.save(localStorage, state);

const view = document.getElementById('view');
const sheet = document.getElementById('sheet');
const toastEl = document.getElementById('toast');

function commit(fn, { quiet = false } = {}) {
  try {
    fn(state);
  } catch (e) {
    toast(e.message || 'Something went wrong.');
    return false;
  }
  S.save(localStorage, state);
  if (!quiet) render();
  return true;
}

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
}

// ---------- helpers ----------

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtDate = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  S.fromISO(iso).toLocaleDateString('en-AU', opts);

const storeById = (id) => state.stores.find((s) => s.id === id);

// Coloured letter badge, so stores are told apart by more than colour.
const mark = (st) => `<span class="mark ${st.colour}" aria-hidden="true">${esc(st.name.trim().charAt(0).toUpperCase())}</span>`;

function chips(p, qty = 1) {
  const best = S.cheapestFor(state, p);
  return `<span class="chips">${state.stores.map((st) => {
    const c = S.priceAt(p, st.id);
    const isBest = best && c !== null && c === best.cents && state.stores.length > 1;
    return `<span class="chip ${isBest ? 'best' : ''}" title="${esc(st.name)}">${mark(st)}<span class="sr-only">${esc(st.name)}</span>${c === null ? '—' : S.money(c * qty)}${isBest ? '<span class="sr-only"> (cheapest)</span>' : ''}</span>`;
  }).join('')}</span>`;
}

const empty = (ico, text, action = '') =>
  `<div class="empty">${icon(ico)}<p>${text}</p>${action}</div>`;

function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'shop';
  const [path, query = ''] = h.split('?');
  const parts = path.split('/');
  return { name: parts[0], id: parts[1], q: new URLSearchParams(query) };
}

// ---------- views ----------

const views = {};

// S02 grocery list + S03 add
views.shop = () => {
  const rows = S.groceryRows(state);
  const t = S.totals(state);
  const sp = S.split(state);
  const sample = state.sample
    ? `<div class="banner info small"><span>These are example items and prices so you can see how it works. Tap an item to put in real shelf prices, or start empty from <a href="#/more">More</a>.</span></div>`
    : '';
  const totalsHtml = rows.length ? `
    <section aria-labelledby="t-h" class="card pad" style="display:grid;gap:var(--s3)">
      <h2 id="t-h" class="section-title" style="margin:0">List total by store</h2>
      <div class="totals">
        ${t.byStore.map((b) => `
          <div class="total ${t.cheapest === b.store.id ? 'best' : ''}">
            <span class="name" title="${esc(b.store.name)}">${mark(b.store)}<span class="txt">${esc(b.store.name)}</span></span>
            <span class="amount">${S.money(t.comparableCount ? b.comparable : b.full)}</span>
            <span class="xs muted">${t.cheapest === b.store.id ? '<strong>Cheapest</strong> · ' : ''}${b.unpriced ? `${b.unpriced} not priced` : 'all priced'}</span>
          </div>`).join('')}
      </div>
      <p class="xs muted" style="margin:0">${t.comparableCount
        ? `Compared on the ${t.comparableCount} of ${t.itemCount} items priced at every store.`
        : 'Add a price at each store to compare. Totals above count whatever is priced.'}</p>
      ${state.feedAt ? `<p class="xs muted" style="margin:0">Store prices from ${fmtDate(state.feedAt.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })}, refreshed weekly${state.feedProblems ? ` · ${state.feedProblems} couldn't be read (see tools/refresh.log)` : ''}.</p>` : ''}
    </section>` : '';
  const savings = sp.savings > 0 && sp.storesUsed > 1
    ? `<a class="banner" href="#/split" style="text-decoration:none">${icon('split')}<span class="grow">Split this shop across stores and save ${S.money(sp.savings)}</span>${icon('right')}</a>`
    : '';
  const list = rows.length ? `
    <div class="row wrap">
      <h2 class="section-title grow" style="margin:0">${rows.length} item${rows.length === 1 ? '' : 's'}</h2>
      <div class="seg" role="group" aria-label="Sort">
        ${[['added', 'Added'], ['az', 'A–Z'], ['za', 'Z–A']].map(([k, l]) =>
          `<button type="button" data-act="sort" data-id="${k}" aria-pressed="${state.sort === k}">${l}</button>`).join('')}
      </div>
    </div>
    <ul class="list card">
      ${rows.map((r) => {
        const best = S.cheapestFor(state, r.product);
        return `<li class="item ${r.checked ? 'checked' : ''}">
          <input type="checkbox" class="check" data-act="tick" data-id="${r.id}" ${r.checked ? 'checked' : ''} aria-label="Got ${esc(r.product.name)}">
          <button type="button" class="item-main" data-act="product" data-id="${r.product.id}" data-item="${r.id}">
            <div class="title">${r.qty > 1 ? `${r.qty} × ` : ''}${esc(r.product.name)} ${S.onSpecial(r.product) ? '<span class="badge special">Special</span>' : ''}</div>
            <div class="meta">${r.product.unit ? esc(r.product.unit) : ''}${chips(r.product, r.qty)}</div>
          </button>
          <span class="price">${best ? S.money(best.cents * r.qty) : '<span class="muted small">no price</span>'}</span>
        </li>`;
      }).join('')}
    </ul>
    <div class="row wrap">
      <button type="button" class="btn secondary sm" data-act="share">${icon('share')}Copy list</button>
      ${rows.some((r) => r.checked) ? '<button type="button" class="btn danger sm" data-act="clear-ticked">Clear ticked items</button>' : ''}
    </div>` : empty('cart', 'Your shopping list is empty. Type above to add what you need.');
  return {
    title: 'Shopping list',
    actions: `<a class="btn icon" href="#/watch" aria-label="Watch list">${icon('eye')}</a><a class="btn icon" href="#/fridge" aria-label="Fridge">${icon('fridge')}</a>`,
    body: `${sample}
      <form class="add-bar" data-form="add" autocomplete="off" role="search">
        <label class="sr-only" for="add">Add an item</label>
        <input id="add" class="input grow" name="q" placeholder="Add an item, e.g. milk" enterkeyhint="done">
        <button class="btn primary icon" style="color:var(--on-accent);background:var(--accent)" aria-label="Add">${icon('plus')}</button>
        <div id="suggest" class="suggest card" hidden></div>
      </form>
      ${savings}${totalsHtml}${list}`,
  };
};

// S05 + S06 split by store, tick off per store
views.split = () => {
  const sp = S.split(state);
  const t = S.totals(state);
  const best = t.byStore.find((b) => b.store.id === t.cheapest);
  const head = sp.savings > 0 && sp.storesUsed > 1
    ? `<div class="banner">${icon('split')}<span>Shopping at ${sp.storesUsed} stores saves ${S.money(sp.savings)} on the items priced everywhere, compared with ${esc(best.store.name)} alone.</span></div>`
    : `<div class="banner info">Splitting would not save anything right now${best ? `: ${esc(best.store.name)} is cheapest on its own` : ''}. Each item is still shown at its cheapest store.</div>`;
  const group = (title, cls, g, total) => `
    <section class="card">
      <h2 class="store-head ${cls}" style="margin:0;font-size:var(--fs-md)"><span class="grow">${title}</span>${total !== null ? `<span class="price">${S.money(total)}</span>` : ''}</h2>
      <ul class="list">${g.map((r) => `
        <li class="item ${r.checked ? 'checked' : ''}">
          <input type="checkbox" class="check" data-act="tick" data-id="${r.id}" ${r.checked ? 'checked' : ''} aria-label="Got ${esc(r.product.name)}">
          <div class="grow"><div class="title">${r.qty > 1 ? `${r.qty} × ` : ''}${esc(r.product.name)}</div>${r.product.unit ? `<div class="meta">${esc(r.product.unit)}</div>` : ''}</div>
          ${r.cents !== undefined ? `<span class="price">${S.money(r.cents * r.qty)}</span>` : ''}
        </li>`).join('')}
      </ul>
    </section>`;
  const body = sp.groups.length || sp.anywhere.length
    ? head + sp.groups.map((g) => group(esc(g.store.name), g.store.colour, g.rows, g.total)).join('')
      + (sp.anywhere.length ? group('Anywhere (no price yet)', 'any', sp.anywhere, null) : '')
    : empty('split', 'Nothing on your list to split yet.', '<a class="btn primary" href="#/shop">Go to list</a>');
  return { title: 'Split by store', back: '#/shop', body };
};

// S07 watch list
views.watch = () => {
  const items = state.watch.map((id) => S.getProduct(state, id)).filter(Boolean)
    .sort((a, b) => S.onSpecial(b) - S.onSpecial(a) || a.name.localeCompare(b.name));
  const specials = items.filter(S.onSpecial).length;
  return {
    title: 'Watch list',
    back: '#/shop',
    body: `<p class="muted small" style="margin:0">Things you buy often. Mark a price as a special when you see one and it floats to the top here.</p>
      <form class="add-bar" data-form="watch-add" autocomplete="off">
        <label class="sr-only" for="watch-q">Watch a product</label>
        <input id="watch-q" class="input grow" name="q" placeholder="Watch a product" list="all-products">
        <datalist id="all-products">${state.products.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist>
        <button class="btn primary">Watch</button>
      </form>
      ${items.length ? `${specials ? `<div class="banner">${icon('tag')}<span>${specials} on special now</span></div>` : ''}
      <ul class="list card">${items.map((p) => `
        <li class="item">
          <button type="button" class="item-main" data-act="product" data-id="${p.id}">
            <div class="title">${esc(p.name)} ${S.onSpecial(p) ? '<span class="badge special">Special</span>' : ''}</div>
            <div class="meta">${chips(p)}</div>
          </button>
          <button type="button" class="btn icon sm" data-act="add-product" data-id="${p.id}" aria-label="Add ${esc(p.name)} to list">${icon('plus')}</button>
          <button type="button" class="btn icon sm" data-act="unwatch" data-id="${p.id}" aria-label="Stop watching ${esc(p.name)}">${icon('close')}</button>
        </li>`).join('')}</ul>`
      : empty('eye', 'Nothing watched yet. Add the things you buy every week.')}`,
  };
};

// S08 fridge
views.fridge = () => {
  const today = S.todayISO();
  const items = [...state.fridge].sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
  return {
    title: 'Fridge & pantry',
    back: '#/shop',
    body: `<p class="muted small" style="margin:0">What you already have. Meal plans skip these when they fill your list.</p>
      <form class="card pad" data-form="fridge-add" style="display:grid;gap:var(--s3)">
        <div class="row wrap">
          <label class="field grow"><span>Item</span><input class="input" name="name" required placeholder="e.g. Eggs"></label>
          <label class="field" style="width:90px"><span>Amount</span><input class="input" name="qty" placeholder="6"></label>
          <label class="field"><span>Use by</span><input class="input" type="date" name="expires"></label>
        </div>
        <button class="btn primary">Add to fridge</button>
      </form>
      ${items.length ? `<ul class="list card">${items.map((f) => {
        const d = f.expires ? S.daysBetween(today, f.expires) : null;
        const badge = d === null ? '' : d < 0 ? '<span class="badge overdue">Past use-by</span>' : d <= 3 ? '<span class="badge soon">Use soon</span>' : '';
        return `<li class="item"><div class="grow"><div class="title">${esc(f.name)} ${badge}</div>
          <div class="meta">${[f.qty, f.expires ? 'use by ' + fmtDate(f.expires) : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
          <button type="button" class="btn icon sm" data-act="fridge-remove" data-id="${f.id}" aria-label="Used up ${esc(f.name)}">${icon('trash')}</button></li>`;
      }).join('')}</ul>` : empty('fridge', 'Nothing logged yet.')}`,
  };
};

// S09 meal plan
views.meals = () => {
  const week = S.mondayOf(route().q.get('w') || S.todayISO());
  const days = S.weekDays(week);
  const today = S.todayISO();
  const planned = S.recipesInWeek(state, week);
  const cost = planned.reduce((acc, r) => { const c = S.recipeCost(state, r); acc.cents += c.cents; acc.unknown += c.unknown; return acc; }, { cents: 0, unknown: 0 });
  const opts = (sel) => `<option value="">—</option>` + state.recipes.map((r) =>
    `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
  const thisWeek = S.mondayOf(today) === week;
  const slots = state.allMeals ? S.MEALS : ['dinner'];
  return {
    title: 'Meal plan',
    actions: `<a class="btn sm secondary" href="#/recipes">${icon('book')}Recipes</a>`,
    body: `
      <div class="row">
        <a class="btn icon" href="#/meals?w=${S.addDays(week, -7)}" aria-label="Previous week">${icon('left')}</a>
        <div class="grow" style="text-align:center"><strong>${thisWeek ? 'This week' : 'Week of ' + fmtDate(week, { day: 'numeric', month: 'short' })}</strong>
          <div class="xs muted">${fmtDate(days[0], { day: 'numeric', month: 'short' })} – ${fmtDate(days[6], { day: 'numeric', month: 'short' })}</div></div>
        <a class="btn icon" href="#/meals?w=${S.addDays(week, 7)}" aria-label="Next week">${icon('right')}</a>
      </div>
      <div class="row" style="justify-content:center"><div class="seg" role="group" aria-label="Meals shown">
        <button type="button" data-act="meal-slots" data-id="dinner" aria-pressed="${!state.allMeals}">Dinners</button>
        <button type="button" data-act="meal-slots" data-id="all" aria-pressed="${!!state.allMeals}">All meals</button>
      </div></div>
      ${state.recipes.length ? '' : `<div class="banner info small"><span>Save a recipe first, then pick it for any day. <a href="#/recipes">Add a recipe</a></span></div>`}
      <div class="card">${days.map((d) => `
        <div class="day ${d === today ? 'today' : ''}" style="border-top:1px solid var(--border)">
          <h3>${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' })}${d === today ? ' <span class="badge paid">Today</span>' : ''}</h3>
          ${slots.map((m) => `<label class="slot"><span class="label">${m}</span>
            <select class="input" data-act="plan" data-id="${d}" data-meal="${m}" aria-label="${m} on ${fmtDate(d)}" ${state.recipes.length ? '' : 'disabled'}>${opts(state.plan[d] && state.plan[d][m])}</select></label>`).join('')}
        </div>`).join('')}
      </div>
      <div class="card pad" style="display:grid;gap:var(--s3)">
        <div class="row"><span class="grow">${planned.length} meal${planned.length === 1 ? '' : 's'} planned</span>
          <span class="price">${planned.length ? '≈ ' + S.money(cost.cents) : ''}</span></div>
        ${cost.unknown ? `<p class="xs muted" style="margin:0">${cost.unknown} ingredient${cost.unknown === 1 ? ' has' : 's have'} no price yet, so the real cost is higher.</p>` : ''}
        <button class="btn primary" data-act="add-missing" data-id="${week}" ${planned.length ? '' : 'disabled'}>${icon('cart')}Add missing ingredients to list</button>
      </div>`,
  };
};

// S10 recipes
views.recipes = () => ({
  title: 'Recipes',
  back: '#/meals',
  actions: `<button class="btn sm primary" data-act="new-recipe">${icon('plus')}New</button>`,
  body: state.recipes.length
    ? `<ul class="list card">${[...state.recipes].sort((a, b) => a.name.localeCompare(b.name)).map((r) => {
        const c = S.recipeCost(state, r);
        return `<li><a class="item" href="#/recipe/${r.id}" style="text-decoration:none;color:inherit">
          <div class="grow"><div class="title">${esc(r.name)}</div><div class="meta">${r.ingredients.length} ingredients · serves ${r.serves}</div></div>
          <span class="price">${c.cents ? '≈ ' + S.money(c.cents) : ''}</span>${icon('right')}</a></li>`;
      }).join('')}</ul>`
    : empty('book', 'No recipes yet. Save the meals you cook so you can plan your week with them.', '<button class="btn primary" data-act="new-recipe">Add a recipe</button>'),
});

views.recipe = (id) => {
  const r = state.recipes.find((x) => x.id === id);
  if (!r) return { title: 'Recipe', back: '#/recipes', body: empty('book', 'That recipe is gone.', '<a class="btn primary" href="#/recipes">All recipes</a>') };
  const c = S.recipeCost(state, r);
  return {
    title: r.name,
    back: '#/recipes',
    body: `
      <section class="card">
        <h2 class="section-title" style="padding:var(--s3) var(--s4) 0">Ingredients</h2>
        <ul class="list">${r.ingredients.map((ing) => {
          const p = S.findProductByName(state, ing);
          const best = p && S.cheapestFor(state, p);
          const have = S.inFridge(state, ing);
          return `<li class="item"><div class="grow"><div class="title">${esc(ing)} ${have ? '<span class="badge paid">In fridge</span>' : ''}</div></div>
            <span class="price small">${best ? S.money(best.cents) + ' at ' + esc(storeById(best.storeId).name) : '<span class="muted">no price</span>'}</span></li>`;
        }).join('') || '<li class="item muted">No ingredients yet.</li>'}</ul>
      </section>
      <p class="muted small" style="margin:0">Serves ${r.serves} · about ${S.money(c.cents)}${c.unknown ? ` plus ${c.unknown} unpriced` : ''}</p>
      ${r.method ? `<section class="card pad"><h2 class="section-title" style="margin:0 0 var(--s2)">Method</h2><p style="margin:0;white-space:pre-wrap">${esc(r.method)}</p></section>` : ''}
      <div class="row wrap">
        <button class="btn primary" data-act="recipe-to-list" data-id="${r.id}">${icon('cart')}Add to list</button>
        <button class="btn secondary" data-act="edit-recipe" data-id="${r.id}">Edit</button>
      </div>`,
  };
};

// S11 + S12 + S13 lists and notes
const KIND = { todo: 'To-do', custom: 'List', note: 'Note' };
views.lists = () => ({
  title: 'My lists',
  actions: `<button class="btn sm primary" data-act="new-list">${icon('plus')}New</button>`,
  body: state.lists.length
    ? `<ul class="list card">${state.lists.map((l) => {
        const open = l.items.filter((i) => !i.done).length;
        return `<li><a class="item" href="#/list/${l.id}" style="text-decoration:none;color:inherit">
          ${icon(l.kind === 'note' ? 'note' : 'lists')}
          <div class="grow"><div class="title">${esc(l.name)}</div>
          <div class="meta">${KIND[l.kind]}${l.kind === 'note' ? (l.body ? ' · ' + esc(l.body.slice(0, 40)) : '') : ` · ${open} to do`}</div></div>${icon('right')}</a></li>`;
      }).join('')}</ul>`
    : empty('lists', 'To-dos, packing lists, notes. As many as you like.', '<button class="btn primary" data-act="new-list">New list</button>'),
});

views.list = (id) => {
  const l = state.lists.find((x) => x.id === id);
  if (!l) return { title: 'List', back: '#/lists', body: empty('lists', 'That list is gone.', '<a class="btn primary" href="#/lists">My lists</a>') };
  const actions = `<button class="btn sm secondary" data-act="edit-list" data-id="${l.id}">Edit</button>`;
  if (l.kind === 'note') {
    return { title: l.name, back: '#/lists', actions,
      body: `<label class="sr-only" for="note">Note</label><textarea id="note" class="input" style="min-height:60vh" data-note="${l.id}" placeholder="Write anything…">${esc(l.body)}</textarea>
        <p class="xs muted" style="margin:0">Saves as you type.</p>` };
  }
  const items = [...l.items.filter((i) => !i.done), ...l.items.filter((i) => i.done)];
  return {
    title: l.name, back: '#/lists', actions,
    body: `<form class="add-bar" data-form="list-add" data-id="${l.id}" autocomplete="off">
        <label class="sr-only" for="li">Add to ${esc(l.name)}</label>
        <input id="li" class="input grow" name="text" placeholder="Add something" enterkeyhint="done">
        <button class="btn primary">Add</button>
      </form>
      ${items.length ? `<ul class="list card">${items.map((i) => `
        <li class="item ${i.done ? 'checked' : ''}">
          <input type="checkbox" class="check" id="c-${i.id}" data-act="list-tick" data-list="${l.id}" data-id="${i.id}" ${i.done ? 'checked' : ''}>
          <label for="c-${i.id}" class="grow title">${esc(i.text)}</label>
          <button type="button" class="btn icon sm" data-act="list-remove" data-list="${l.id}" data-id="${i.id}" aria-label="Delete ${esc(i.text)}">${icon('trash')}</button>
        </li>`).join('')}</ul>` : empty('check', 'Nothing here yet.')}`,
  };
};

// S14 bills
views.bills = () => {
  const today = S.todayISO();
  const sum = S.billsSummary(state, today);
  const label = { overdue: 'Overdue', soon: 'Due soon', paid: 'Paid', later: '' };
  return {
    title: 'Bills',
    actions: `<button class="btn sm primary" data-act="new-bill">${icon('plus')}Add</button>`,
    body: state.bills.length ? `
      <div class="totals">
        <div class="total"><span class="name">Due in 30 days</span><span class="amount">${S.money(sum.next30)}</span>${sum.overdue ? `<span class="xs badge overdue">${sum.overdue} overdue</span>` : ''}</div>
        <div class="total"><span class="name">Subscriptions</span><span class="amount">${S.money(sum.subsMonthly)}<span class="small muted">/mo</span></span><span class="xs muted">${S.money(sum.subsYearly)} a year · ${sum.subCount}</span></div>
      </div>
      <ul class="list card">${sum.sorted.map((b) => {
        const st = S.billStatus(b, today);
        return `<li class="item ${b.paid ? 'checked' : ''}">
          <button type="button" class="item-main" data-act="edit-bill" data-id="${b.id}">
            <div class="title">${esc(b.name)} ${label[st] ? `<span class="badge ${st}">${label[st]}</span>` : ''}</div>
            <div class="meta">${b.paid ? 'Paid' : 'Due ' + fmtDate(b.due)}${b.repeat !== 'none' ? ' · ' + b.repeat : ''}${b.subscription ? ' · subscription' : ''}</div>
          </button>
          <span class="price">${S.money(b.cents)}</span>
          ${b.paid ? '' : `<button type="button" class="btn sm secondary" data-act="pay-bill" data-id="${b.id}" aria-label="Mark ${esc(b.name)} paid">Paid</button>`}
        </li>`;
      }).join('')}</ul>
      <p class="xs muted" style="margin:0">Marking a repeating bill paid moves it to its next due date.</p>`
      : empty('bills', 'Keep every bill and subscription in one place, with what is due next.', '<button class="btn primary" data-act="new-bill">Add a bill</button>'),
  };
};

// Price book
views.prices = () => {
  const q = route().q.get('q') || '';
  const list = (q ? S.searchProducts(state, q) : [...state.products].sort((a, b) => a.name.localeCompare(b.name)));
  return {
    title: 'Price book',
    back: '#/more',
    actions: `<button class="btn sm primary" data-act="new-product">${icon('plus')}New</button>`,
    body: `<p class="muted small" style="margin:0">Every product you have priced. Update a price when you see it on the shelf or a receipt.</p>
      ${list.length ? `<ul class="list card">${list.map((p) => `
        <li class="item">
          <button type="button" class="item-main" data-act="product" data-id="${p.id}">
            <div class="title">${esc(p.name)} ${S.onSpecial(p) ? '<span class="badge special">Special</span>' : ''}</div>
            <div class="meta">${p.unit ? esc(p.unit) : ''}${chips(p)}</div>
          </button>
          <button type="button" class="btn icon sm" data-act="add-product" data-id="${p.id}" aria-label="Add ${esc(p.name)} to list">${icon('plus')}</button>
        </li>`).join('')}</ul>` : empty('tag', 'No products yet. Add items to your list and they land here.')}`,
  };
};

// S16 more / settings
views.more = () => ({
  title: 'More',
  body: `
    <ul class="list card">
      ${[['#/watch', 'eye', 'Watch list'], ['#/fridge', 'fridge', 'Fridge & pantry'], ['#/recipes', 'book', 'Recipes'], ['#/prices', 'tag', 'Price book']].map(([h, i, l]) =>
        `<li><a class="item" href="${h}" style="text-decoration:none;color:inherit">${icon(i)}<span class="grow title">${l}</span>${icon('right')}</a></li>`).join('')}
    </ul>
    <h2 class="section-title">Stores</h2>
    <ul class="list card">${state.stores.map((st) => `
      <li class="item">${mark(st)}
        <label class="sr-only" for="st-${st.id}">Store name</label>
        <input id="st-${st.id}" class="input grow" value="${esc(st.name)}" data-act="rename-store" data-id="${st.id}">
        <button type="button" class="btn icon sm" data-act="remove-store" data-id="${st.id}" aria-label="Remove ${esc(st.name)}" ${state.stores.length <= 1 ? 'disabled' : ''}>${icon('trash')}</button></li>`).join('')}
    </ul>
    <form class="add-bar" data-form="store-add" autocomplete="off">
      <label class="sr-only" for="new-store">New store</label>
      <input id="new-store" class="input grow" name="name" placeholder="Add a store, e.g. IGA">
      <button class="btn secondary">Add</button>
    </form>
    <h2 class="section-title">Your data</h2>
    <div class="card pad" style="display:grid;gap:var(--s3)">
      <p class="small muted" style="margin:0">Everything lives on this device only. Save a backup now and then, and load it on a new phone.</p>
      <div class="row wrap">
        <button type="button" class="btn secondary" data-act="export">${icon('download')}Save backup</button>
        <label class="btn secondary">${icon('upload')}Load backup<input type="file" accept="application/json,.json" data-act="import" class="sr-only"></label>
      </div>
    </div>
    <h2 class="section-title">Store prices</h2>
    <div class="card pad" style="display:grid;gap:var(--s3)">
      <p class="small muted" style="margin:0">Run the price helper on your computer (see the README), then load the file it saves here. You check every match before anything changes.</p>
      <label class="btn secondary">${icon('tag')}Load prices<input type="file" accept="application/json,.json" data-act="import-prices" class="sr-only"></label>
      <button type="button" class="btn danger" data-act="reset">Start empty (deletes everything)</button>
    </div>
    <p class="xs muted" style="margin:0">Larder · a personal grocery and life list. No accounts, no ads, nothing to pay.</p>`,
});

// ---------- render ----------

const TABS = [['shop', 'cart', 'Shop', ['shop', 'split', 'watch', 'fridge', 'prices']], ['meals', 'meals', 'Meals', ['meals', 'recipes', 'recipe']],
  ['lists', 'lists', 'Lists', ['lists', 'list']], ['bills', 'bills', 'Bills', ['bills']], ['more', 'more', 'More', ['more']]];

let renderedHash = null;
function render() {
  renderedHash = location.hash;
  const r = route();
  const fn = views[r.name] || views.shop;
  const v = fn(r.id);
  const focusedId = document.activeElement && document.activeElement.id;
  document.title = `${v.title} · Larder`;
  view.innerHTML = `
    <header class="topbar">
      ${v.back ? `<a class="btn icon" href="${v.back}" aria-label="Back">${icon('left')}</a>` : ''}
      <h1>${esc(v.title)}</h1>${v.actions || ''}
    </header>
    <main id="main">${v.body}</main>`;
  document.getElementById('tabs').innerHTML = TABS.map(([h, i, l, names]) =>
    `<li><a href="#/${h}" ${names.includes(r.name) || (!views[r.name] && h === 'shop') ? 'aria-current="page"' : ''}><span class="ico">${icon(i)}</span>${l}</a></li>`).join('');
  if (focusedId) {
    const el = document.getElementById(focusedId);
    if (el) el.focus();
  }
}

let lastRoute = '';
window.addEventListener('hashchange', () => {
  const r = route().name + '/' + (route().id || '');
  // A sheet may already have rendered the new route; a second render would wipe typed input.
  if (location.hash !== renderedHash) render();
  if (r !== lastRoute) window.scrollTo(0, 0);
  lastRoute = r;
});

// ---------- sheets ----------

function openSheet(html, onSubmit) {
  sheet.innerHTML = `<form novalidate>${html}<p class="error" role="alert" hidden></p></form>`;
  const form = sheet.querySelector('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const action = (e.submitter && e.submitter.value) || 'save';
    const err = form.querySelector('.error');
    try {
      const keep = onSubmit(new FormData(form), action, form);
      if (keep === true) return;
      S.save(localStorage, state);
      sheet.close();
      render();
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  });
  form.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => sheet.close()));
  sheet.showModal();
  const first = form.querySelector('input:not([type=checkbox]),textarea,select');
  if (first) first.focus();
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener('close', () => { sheet.innerHTML = ''; });

const closeBtn = '<button type="button" class="btn icon sm" data-close aria-label="Close">' + icon('close') + '</button>';
const head = (t) => `<div class="row"><h2 class="grow">${esc(t)}</h2>${closeBtn}</div>`;

function productSheet(productId, itemId) {
  const p = S.getProduct(state, productId);
  if (!p) return;
  const item = itemId ? state.grocery.find((g) => g.id === itemId) : state.grocery.find((g) => g.productId === productId);
  const watched = state.watch.includes(p.id);
  openSheet(`${head(p.name)}
    <div class="row wrap">
      <label class="field grow"><span>Name</span><input class="input" name="name" value="${esc(p.name)}" required></label>
      <label class="field" style="width:120px"><span>Size</span><input class="input" name="unit" value="${esc(p.unit)}" placeholder="500 g"></label>
    </div>
    ${item ? `<div class="row"><span class="grow strong">Quantity on list</span>
      <span class="stepper"><button type="button" class="btn icon sm" data-step="-1" aria-label="Less">${icon('minus')}</button>
      <output name="qtyOut" aria-live="polite">${item.qty}</output><input type="hidden" name="qty" value="${item.qty}">
      <button type="button" class="btn icon sm" data-step="1" aria-label="More">${icon('plus')}</button></span></div>` : ''}
    <fieldset class="price-grid" style="border:0;padding:0;margin:0">
      <legend class="strong" style="margin-bottom:var(--s2)">Price at each store</legend>
      ${state.stores.map((st) => {
        const e = p.prices[st.id];
        return `<div class="row">
          <label class="row grow" for="pr-${st.id}">${mark(st)}${esc(st.name)}${e && e.source === 'feed' ? ' <span class="xs muted" title="From the weekly refresh">↻</span>' : ''}</label>
          <input id="pr-${st.id}" class="input" style="width:110px" name="price-${st.id}" inputmode="decimal" placeholder="$0.00" value="${e ? (e.cents / 100).toFixed(2) : ''}" aria-label="Price at ${esc(st.name)}">
          <label class="row small"><input type="checkbox" class="check" name="special-${st.id}" ${e && e.special ? 'checked' : ''}>Special</label>
        </div>`;
      }).join('')}
      <p class="xs muted" style="margin:0">Leave a store blank if you don't know or it doesn't sell it.${Object.values(p.prices).some((x) => x.source === 'feed') ? ' ↻ prices update every Wednesday; a price you type stays until the next update.' : ''}</p>
    </fieldset>
    <label class="row"><input type="checkbox" class="check" name="watch" ${watched ? 'checked' : ''}>Keep an eye on this (watch list)</label>
    <div class="actions">
      ${item ? '<button class="btn danger" value="remove">Remove from list</button>' : '<button class="btn danger" value="delete">Delete product</button>'}
      <span class="spacer"></span>
      ${item ? '' : '<button class="btn secondary" value="add">Add to list</button>'}
      <button class="btn primary" value="save">Save</button>
    </div>`, (fd, action) => {
    if (action === 'remove') { S.removeGrocery(state, item.id); toast(`Removed ${p.name}`); return; }
    if (action === 'delete') { if (!confirm(`Delete ${p.name} and its prices?`)) return true; S.deleteProduct(state, p.id); return; }
    const prices = {};
    for (const st of state.stores) {
      const c = S.parseMoney(fd.get('price-' + st.id));
      if (Number.isNaN(c)) throw new Error(`${st.name}: enter a price like 3.50`);
      prices[st.id] = c;
    }
    const newName = String(fd.get('name')).trim();
    const clash = S.findProductByName(state, newName);
    if (!newName) throw new Error('Give it a name.');
    if (clash && clash.id !== p.id) throw new Error(`You already have “${clash.name}”.`);
    S.updateProduct(state, p.id, { name: newName, unit: String(fd.get('unit')).trim() });
    for (const st of state.stores) {
      const cur = p.prices[st.id];
      const special = fd.get('special-' + st.id) === 'on';
      if (cur && prices[st.id] === cur.cents && special === cur.special) continue;
      S.setPrice(state, p.id, st.id, prices[st.id], special);
    }
    if (item) S.setQty(state, item.id, Number(fd.get('qty')));
    if ((fd.get('watch') === 'on') !== watched) S.toggleWatch(state, p.id);
    if (action === 'add') { S.addToGrocery(state, p.id); toast(`Added ${p.name}`); }
  });
  sheet.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    const input = sheet.querySelector('[name=qty]');
    const v = Math.max(1, Math.min(99, Number(input.value) + Number(b.dataset.step)));
    input.value = v;
    sheet.querySelector('[name=qtyOut]').textContent = v;
  }));
}

function recipeSheet(id) {
  const r = id ? state.recipes.find((x) => x.id === id) : null;
  openSheet(`${head(r ? 'Edit recipe' : 'New recipe')}
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(r ? r.name : '')}" required placeholder="e.g. Chicken stir-fry"></label>
    <label class="field" style="width:120px"><span>Serves</span><input class="input" name="serves" type="number" min="1" max="50" value="${r ? r.serves : 4}"></label>
    <label class="field"><span>Ingredients, one per line</span><textarea class="input" name="ingredients" placeholder="Chicken thigh&#10;Broccoli&#10;Soy sauce">${esc(r ? r.ingredients.join('\n') : '')}</textarea></label>
    <label class="field"><span>Method (optional)</span><textarea class="input" name="method">${esc(r ? r.method : '')}</textarea></label>
    <p class="xs muted" style="margin:0">Use the same names as your shopping list so prices match up.</p>
    <div class="actions">${r ? '<button class="btn danger" value="delete">Delete</button><span class="spacer"></span>' : ''}<button class="btn primary" value="save">Save</button></div>`,
  (fd, action) => {
    if (action === 'delete') { if (!confirm(`Delete ${r.name}?`)) return true; S.deleteRecipe(state, r.id); location.hash = '#/recipes'; return; }
    const data = { name: fd.get('name'), serves: fd.get('serves'), ingredients: String(fd.get('ingredients')).split('\n'), method: String(fd.get('method')).trim() };
    if (r) S.updateRecipe(state, r.id, data);
    else { const n = S.addRecipe(state, { ...data, serves: Math.max(1, parseInt(data.serves, 10) || 4) }); location.hash = '#/recipe/' + n.id; }
  });
}

function listSheet(id) {
  const l = id ? state.lists.find((x) => x.id === id) : null;
  openSheet(`${head(l ? 'Edit list' : 'New list')}
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(l ? l.name : '')}" required placeholder="e.g. Weekend jobs"></label>
    ${l ? '' : `<label class="field"><span>Type</span><select class="input" name="kind">
      <option value="todo">To-do list</option><option value="custom">Other list</option><option value="note">Note</option></select></label>`}
    <div class="actions">${l ? '<button class="btn danger" value="delete">Delete</button><span class="spacer"></span>' : ''}<button class="btn primary" value="save">${l ? 'Save' : 'Create'}</button></div>`,
  (fd, action) => {
    if (action === 'delete') { if (!confirm(`Delete ${l.name}?`)) return true; S.deleteList(state, l.id); location.hash = '#/lists'; return; }
    if (l) { S.renameList(state, l.id, fd.get('name')); return; }
    const n = S.addList(state, { kind: fd.get('kind'), name: fd.get('name') });
    location.hash = '#/list/' + n.id;
  });
}

function billSheet(id) {
  const b = id ? state.bills.find((x) => x.id === id) : null;
  openSheet(`${head(b ? 'Edit bill' : 'New bill')}
    <label class="field"><span>What is it</span><input class="input" name="name" value="${esc(b ? b.name : '')}" required placeholder="e.g. Internet"></label>
    <div class="row wrap">
      <label class="field grow"><span>Amount</span><input class="input" name="amount" inputmode="decimal" placeholder="$0.00" value="${b ? (b.cents / 100).toFixed(2) : ''}" required></label>
      <label class="field grow"><span>Next due</span><input class="input" type="date" name="due" value="${b ? b.due : S.todayISO()}" required></label>
    </div>
    <label class="field"><span>Repeats</span><select class="input" name="repeat">${S.REPEATS.map((r) =>
      `<option value="${r}" ${(b ? b.repeat : 'monthly') === r ? 'selected' : ''}>${r === 'none' ? 'Just once' : r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select></label>
    <label class="row"><input type="checkbox" class="check" name="subscription" ${b && b.subscription ? 'checked' : ''}>It's a subscription (count it in the monthly total)</label>
    ${b && b.paid ? '<label class="row"><input type="checkbox" class="check" name="unpaid">Mark as not paid</label>' : ''}
    <div class="actions">${b ? '<button class="btn danger" value="delete">Delete</button><span class="spacer"></span>' : ''}<button class="btn primary" value="save">Save</button></div>`,
  (fd, action) => {
    if (action === 'delete') { if (!confirm(`Delete ${b.name}?`)) return true; S.deleteBill(state, b.id); return; }
    const cents = S.parseMoney(fd.get('amount'));
    if (cents === null || Number.isNaN(cents)) throw new Error('Enter an amount like 45.50.');
    const data = { name: String(fd.get('name')).trim(), cents, due: fd.get('due'), repeat: fd.get('repeat'), subscription: fd.get('subscription') === 'on' };
    if (b) {
      if (!data.name) throw new Error('Give the bill a name.');
      if (!data.due) throw new Error('Pick a due date.');
      S.updateBill(state, b.id, { ...data, ...(fd.get('unpaid') === 'on' ? { paid: false } : {}) });
    } else S.addBill(state, data);
  });
}

function priceReviewSheet({ rows, problems }) {
  if (!rows.length) { toast(problems.length ? `No prices to load. ${problems[0]}` : 'No prices in that file match your products.'); return; }
  openSheet(`${head('Check prices')}
    <p class="small muted" style="margin:0">Untick anything that matched the wrong product. Unticked rows are left alone.</p>
    <ul class="list card" style="max-height:55vh;overflow:auto">${rows.map((r, i) => `
      <li class="item"><input type="checkbox" class="check" name="r${i}" id="r${i}" ${r.likely ? 'checked' : ''}>
        <label for="r${i}" class="grow"><div class="title">${esc(r.product)} · ${esc(r.store)} ${r.special ? '<span class="badge special">Special</span>' : ''}</div>
        <div class="meta">${r.likely ? '' : '<strong>Check:</strong> '}found “${esc(r.matched || 'unnamed')}”</div></label>
        <span class="price small">${r.old !== null ? `<span class="muted">${S.money(r.old)} → </span>` : ''}${S.money(r.cents)}</span></li>`).join('')}
    </ul>
    ${problems.length ? `<details class="small"><summary>${problems.length} could not be looked up</summary><ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}
    <div class="actions"><button class="btn primary" value="save">Save ticked prices</button></div>`,
  (fd) => {
    const picked = rows.filter((_, i) => fd.get('r' + i) === 'on');
    S.applyFetchedPrices(state, picked);
    toast(`Updated ${picked.length} price${picked.length === 1 ? '' : 's'}`);
  });
}

// ---------- events ----------

function addFromBar(text) {
  const q = String(text || '').trim();
  if (!q) return;
  commit((s) => {
    const p = S.findProductByName(s, q) || S.addProduct(s, { name: q });
    S.addToGrocery(s, p.id);
    toast(`Added ${p.name}`);
  });
  const input = document.getElementById('add');
  if (input) { input.value = ''; input.focus(); }
}

function showSuggestions(q) {
  const box = document.getElementById('suggest');
  if (!box) return;
  const clean = q.trim();
  if (!clean) { box.hidden = true; box.innerHTML = ''; return; }
  const hits = S.searchProducts(state, clean);
  const exact = hits.some((p) => p.name.toLowerCase() === clean.toLowerCase());
  box.innerHTML = `<ul class="list">${hits.map((p) => {
    const best = S.cheapestFor(state, p);
    return `<li><button type="button" class="item" data-act="suggest" data-id="${p.id}">
      <div class="grow"><div class="title">${esc(p.name)}</div>${p.unit ? `<div class="meta">${esc(p.unit)}</div>` : ''}</div>
      <span class="price small">${best ? 'from ' + S.money(best.cents) : ''}</span></button></li>`;
  }).join('')}${exact ? '' : `<li><button type="button" class="item" data-act="suggest-new">${icon('plus')}<span class="grow">Add “${esc(clean)}”</span></button></li>`}</ul>`;
  box.hidden = false;
}

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'add') showSuggestions(t.value);
  if (t.dataset.note) commit((s) => S.setNote(s, t.dataset.note, t.value), { quiet: true });
});

document.addEventListener('keydown', (e) => {
  if (e.target.id === 'add' && e.key === 'Escape') showSuggestions('');
});

document.addEventListener('focusout', (e) => {
  if (e.target.id === 'add') setTimeout(() => {
    const box = document.getElementById('suggest');
    if (box && !box.contains(document.activeElement) && document.activeElement && document.activeElement.id !== 'add') showSuggestions('');
  }, 150);
});

document.addEventListener('submit', (e) => {
  const f = e.target;
  if (!f.dataset.form) return;
  e.preventDefault();
  const fd = new FormData(f);
  switch (f.dataset.form) {
    case 'add': addFromBar(fd.get('q')); break;
    case 'watch-add': {
      const q = String(fd.get('q') || '').trim();
      if (!q) return;
      commit((s) => {
        const p = S.findProductByName(s, q) || S.addProduct(s, { name: q });
        if (!s.watch.includes(p.id)) s.watch.push(p.id);
      });
      break;
    }
    case 'fridge-add':
      if (commit((s) => S.addFridge(s, { name: fd.get('name'), qty: String(fd.get('qty')).trim(), expires: fd.get('expires') }))) {
        document.querySelector('[data-form=fridge-add] [name=name]')?.focus();
      }
      break;
    case 'list-add':
      commit((s) => S.addListItem(s, f.dataset.id, fd.get('text')));
      document.getElementById('li')?.focus();
      break;
    case 'store-add':
      commit((s) => S.addStore(s, fd.get('name')));
      break;
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  const act = t.dataset.act;
  if (!act) return;
  if (act === 'tick') commit((s) => S.toggleChecked(s, t.dataset.id));
  if (act === 'list-tick') commit((s) => S.toggleListItem(s, t.dataset.list, t.dataset.id));
  if (act === 'plan') commit((s) => S.setPlan(s, t.dataset.id, t.dataset.meal, t.value), { quiet: false });
  if (act === 'rename-store') commit((s) => S.renameStore(s, t.dataset.id, t.value));
  if (act === 'import-prices' && t.files[0]) {
    t.files[0].text().then((txt) => {
      try { priceReviewSheet(S.parsePriceFile(state, txt)); } catch (ex) { toast(ex.message.includes('Larder') ? ex.message : 'Could not read that file.'); }
      t.value = '';
    });
  }
  if (act === 'import' && t.files[0]) {
    t.files[0].text().then((txt) => {
      try {
        const next = S.importJSON(txt);
        if (!confirm('Replace everything on this device with that backup?')) return;
        state = next;
        S.save(localStorage, state);
        render();
        toast('Backup loaded');
      } catch (ex) {
        toast(ex.message.includes('Larder') ? ex.message : 'Could not read that file.');
      }
    });
  }
});

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.matches('input, select')) return;
  const { act, id } = el.dataset;
  switch (act) {
    case 'sort': commit((s) => { s.sort = id; }); break;
    case 'meal-slots': commit((s) => { s.allMeals = id === 'all'; }); break;
    case 'product': productSheet(id, el.dataset.item); break;
    case 'suggest': {
      const p = S.getProduct(state, id);
      if (p) addFromBar(p.name);
      break;
    }
    case 'suggest-new': addFromBar(document.getElementById('add').value); break;
    case 'add-product': commit((s) => { S.addToGrocery(s, id); toast(`Added ${S.getProduct(s, id).name}`); }); break;
    case 'unwatch': commit((s) => S.toggleWatch(s, id)); break;
    case 'clear-ticked': commit((s) => S.clearChecked(s)); break;
    case 'share': {
      const text = S.shareText(state);
      try {
        if (navigator.share) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); toast('List copied'); }
      } catch { /* user cancelled share */ }
      break;
    }
    case 'fridge-remove': commit((s) => S.removeFridge(s, id)); break;
    case 'add-missing': {
      let added = [];
      commit((s) => { added = S.addMissingToGrocery(s, id); });
      toast(added.length ? `Added ${added.length} item${added.length === 1 ? '' : 's'} to your list` : 'You have everything already');
      break;
    }
    case 'new-recipe': recipeSheet(); break;
    case 'edit-recipe': recipeSheet(id); break;
    case 'recipe-to-list': {
      const r = state.recipes.find((x) => x.id === id);
      let n = 0;
      commit((s) => {
        for (const ing of r.ingredients) {
          if (S.inFridge(s, ing)) continue;
          const p = S.addProduct(s, { name: ing });
          if (!s.grocery.some((g) => g.productId === p.id && !g.checked)) { S.addToGrocery(s, p.id); n++; }
        }
      });
      toast(n ? `Added ${n} item${n === 1 ? '' : 's'}` : 'All on your list or in the fridge');
      break;
    }
    case 'new-list': listSheet(); break;
    case 'edit-list': listSheet(id); break;
    case 'list-remove': commit((s) => S.removeListItem(s, el.dataset.list, id)); break;
    case 'new-bill': billSheet(); break;
    case 'edit-bill': billSheet(id); break;
    case 'pay-bill': {
      const b = state.bills.find((x) => x.id === id);
      commit((s) => S.payBill(s, id));
      toast(b.paid ? `${b.name} paid` : `${b.name} paid · next due ${fmtDate(b.due)}`);
      break;
    }
    case 'new-product': {
      const name = prompt('Product name');
      if (name && name.trim()) {
        let p;
        if (commit((s) => { p = S.addProduct(s, { name }); })) productSheet(p.id);
      }
      break;
    }
    case 'remove-store': {
      const st = storeById(id);
      if (st && confirm(`Remove ${st.name} and every price you saved for it?`)) commit((s) => S.removeStore(s, id));
      break;
    }
    case 'export': {
      const blob = new Blob([S.exportJSON(state)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `larder-backup-${S.todayISO()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      break;
    }
    case 'reset':
      if (confirm('Delete every list, price, recipe and bill on this device? Save a backup first if you might want them.')) {
        commit((s) => S.clearSample(s));
        location.hash = '#/shop';
      }
      break;
  }
});

// Weekly prices published next to the app by tools/refresh.mjs.
async function checkFeed() {
  try {
    const res = await fetch('prices.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const feed = await res.json();
    let r = null;
    commit((st) => { r = S.applyFeed(st, feed); }, { quiet: true });
    if (r) {
      S.save(localStorage, state);
      if (!sheet.open) render();
      if (r.updated) toast(`Prices updated (${r.updated})`);
    }
  } catch { /* offline or no feed yet */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkFeed(); });

if (loaded.recovered) toast('Your saved data could not be read. A copy was kept; starting fresh.');
lastRoute = route().name + '/' + (route().id || '');
render();
checkFeed();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
