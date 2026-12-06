import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceFromJsonLd, toCents, titleFromTile, isSpecial } from '../tools/lib.mjs';

test('price from schema.org JSON-LD, in its common shapes', () => {
  assert.deepEqual(priceFromJsonLd(['{"@type":"Product","name":"Milk 2L","offers":{"@type":"Offer","price":"3.30"}}']), { cents: 330, title: 'Milk 2L' });
  assert.deepEqual(priceFromJsonLd(['{"@graph":[{"@type":"BreadcrumbList"},{"@type":["Product"],"name":"Eggs","offers":[{"price":5.5}]}]}']), { cents: 550, title: 'Eggs' });
  assert.deepEqual(priceFromJsonLd(['not json', '{"@type":"Product","name":"X","offers":{"lowPrice":"1.99"}}']), { cents: 199, title: 'X' });
  assert.equal(priceFromJsonLd(['{"@type":"Organization"}', '{"@type":"Product","offers":{"price":"0"}}']), null);
});

test('price text and tile names', () => {
  assert.equal(toCents('$3.30'), 330);
  assert.equal(toCents('$ 12'), 1200);
  assert.equal(toCents('free'), null);
  assert.equal(titleFromTile('Sponsored\nSave $1.00\nBrand Milk 2L\n$3.30\n$1.65 per 1L'), 'Brand Milk 2L');
  assert.equal(isSpecial('Was $3.50'), true);
  assert.equal(isSpecial('$3.30'), false);
});
