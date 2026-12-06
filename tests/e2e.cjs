const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Rolled oats' : undefined));
  const shot = (n) => page.screenshot({ path: `replica/clone-screens/${n}.png`, fullPage: true });
  const base = process.env.BASE || 'http://localhost:8765/';
  await page.goto(base);
  await page.waitForSelector('.total');
  await shot('S02-shop');
  const log = [];
  log.push('totals: ' + (await page.locator('.total').allInnerTexts()).map((t) => t.replace(/\n/g, ' ')).join(' | '));
  log.push('banner: ' + await page.locator('a.banner').innerText());
  // F01 add item via search
  await page.fill('#add', 'ban');
  await page.waitForSelector('#suggest:not([hidden])');
  await shot('S03-search');
  await page.click('[data-act=suggest]');
  log.push('after add: ' + await page.locator('.list.card > li').count() + ' items');
  await page.fill('#add', 'Tomato paste');
  await page.press('#add', 'Enter');
  log.push('after new: ' + await page.locator('.list.card > li').count() + ' items');
  // S04 product sheet: set prices
  await page.click('text=Tomato paste');
  await page.waitForSelector('dialog[open]');
  await page.fill('#pr-s1', '1.20'); await page.fill('#pr-s2', '1.10'); await page.fill('#pr-s3', 'abc');
  await page.click('dialog button[value=save]');
  log.push('bad price error: ' + await page.locator('dialog .error').innerText());
  await page.fill('#pr-s3', '0.95');
  await page.click('dialog [data-step="1"]');
  await shot('S04-product');
  await page.click('dialog button[value=save]');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  log.push('tomato row: ' + (await page.locator('li', { hasText: 'Tomato paste' }).innerText()).replace(/\n/g, ' '));
  // tick and sort
  await page.locator('input[aria-label="Got Full cream milk"]').check();
  await page.click('[data-act=sort][data-id=az]');
  log.push('order: ' + (await page.locator('.list.card .title').allInnerTexts()).join(', '));
  // F02 split
  await page.click('a.banner');
  await page.waitForSelector('.store-head');
  await shot('S05-split');
  log.push('split: ' + (await page.locator('.store-head').allInnerTexts()).map((t) => t.replace(/\n/g, ' ')).join(' | '));
  // F03 watch
  await page.goto(base + '#/watch');
  await page.fill('#watch-q', 'Spaghetti'); await page.press('#watch-q', 'Enter');
  await shot('S07-watch');
  log.push('watch: ' + (await page.locator('.list.card .title').allInnerTexts()).join(', '));
  // S08 fridge
  await page.goto(base + '#/fridge');
  await page.fill('[name=name]', 'Brown onion'); await page.click('text=Add to fridge');
  log.push('fridge: ' + (await page.locator('.list.card .title').allInnerTexts()).join(', '));
  await shot('S08-fridge');
  // F04 meals
  await page.goto(base + '#/meals');
  await page.waitForSelector('.day');
  await shot('S09-meals');
  await page.click('[data-act=add-missing]');
  log.push('toast: ' + await page.locator('#toast').innerText());
  await page.goto(base + '#/recipes');
  await page.click('[data-act=new-recipe] >> nth=0');
  await page.fill('dialog [name=name]', 'Porridge');
  await page.fill('dialog [name=ingredients]', 'Rolled oats\nFull cream milk\nHoney');
  await page.click('dialog button[value=save]');
  await page.waitForURL(/#\/recipe\//);
  await shot('S10-recipe');
  log.push('recipe page: ' + await page.locator('h1').innerText());
  await page.goto(base + '#/meals');
  await page.click('[data-act=meal-slots][data-id=all]'); const tomorrowSel = page.locator('select[data-meal=breakfast]').nth(1);
  await tomorrowSel.selectOption({ label: 'Porridge' });
  log.push('planned: ' + await page.locator('.card.pad .grow').first().innerText());
  // F06 lists + notes
  await page.goto(base + '#/lists');
  await page.click('[data-act=new-list] >> nth=0');
  await page.fill('dialog [name=name]', 'Packing');
  await page.click('dialog button[value=save]');
  await page.waitForURL(/#\/list\//);
  await page.fill('#li', 'Sunscreen'); await page.press('#li', 'Enter');
  await page.fill('#li', 'Hat'); await page.press('#li', 'Enter');
  await page.locator('.list.card input[type=checkbox]').first().check();
  await shot('S12-list');
  log.push('list: ' + (await page.locator('.list.card label').allInnerTexts()).join(', '));
  await page.goto(base + '#/lists');
  await page.click('[data-act=new-list] >> nth=0');
  await page.fill('dialog [name=name]', 'Ideas');
  await page.selectOption('dialog [name=kind]', 'note');
  await page.click('dialog button[value=save]');
  await page.waitForSelector('#note');
  await page.fill('#note', 'Try the new market on Saturday');
  await page.goto(base + '#/lists');
  await shot('S11-lists');
  log.push('lists: ' + (await page.locator('.list.card .meta').allInnerTexts()).join(' / '));
  // F05 bills
  await page.goto(base + '#/bills');
  await page.click('[data-act=new-bill] >> nth=0');
  await page.fill('dialog [name=name]', 'Netflix');
  await page.fill('dialog [name=amount]', '18.99');
  await page.check('dialog [name=subscription]');
  await page.click('dialog button[value=save]');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  await page.click('[aria-label="Mark Phone plan paid"]');
  log.push('bill toast: ' + await page.locator('#toast').innerText());
  await shot('S14-bills');
  log.push('bills totals: ' + (await page.locator('.total').allInnerTexts()).map((t) => t.replace(/\n/g, ' ')).join(' | '));
  // more + persistence
  await page.goto(base + '#/more');
  await shot('S16-more');
  await page.reload();
  await page.goto(base + '#/shop');
  log.push('after reload items: ' + await page.locator('.list.card > li').count());
  // desktop width
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot('S02-shop-desktop');
  // keyboard: focus add box, type, enter
  await page.focus('#add'); await page.keyboard.type('Butter'); await page.keyboard.press('Enter');
  log.push('keyboard add: ' + await page.locator('li', { hasText: 'Butter' }).count());
  // reset -> empty states
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '#/more');
  await page.click('[data-act=reset]');
  await page.waitForSelector('.empty');
  await shot('S02-empty');
  for (const r of ['meals', 'lists', 'bills', 'watch', 'fridge', 'recipes', 'prices', 'split', 'list/nope']) {
    await page.goto(base + '#/' + r);
    log.push(r + ': ' + (await page.locator('.empty p').count() ? 'empty state ok' : (await page.locator('main').innerText()).slice(0, 60).replace(/\n/g, ' ')));
  }
  console.log(log.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await b.close();
})();
