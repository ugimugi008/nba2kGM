import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from './players';
import { ATTRIBUTE_ROWS } from './attributeRows';
import { ATTRIBUTE_ORDER, decodeAttributeRow, formatHeight } from './attributes';

const find = (name: string, year: number) => {
  const card = BASE_PLAYERS.find((p) => p.name === name && p.year === year);
  assert.ok(card, `${name} ${year}`);
  return decodeAttributeRow(ATTRIBUTE_ROWS[card.id])!;
};

test('every card has attributes, a height and a weight, all in range', () => {
  for (const p of BASE_PLAYERS) {
    const a = decodeAttributeRow(ATTRIBUTE_ROWS[p.id] ?? '');
    assert.ok(a, p.id);
    for (const k of ATTRIBUTE_ORDER) assert.ok(a.values[k] >= 25 && a.values[k] <= 99, `${p.id} ${k}=${a.values[k]}`);
    assert.ok(a.heightIn && a.heightIn >= 63 && a.heightIn <= 91, `${p.id} height ${a.heightIn}`);
    assert.ok(a.weightLb && a.weightLb >= 130 && a.weightLb <= 330, `${p.id} weight ${a.weightLb}`);
  }
  assert.equal(Object.keys(ATTRIBUTE_ROWS).length, BASE_PLAYERS.length);
});

test('defenders differ the way they really did', () => {
  const payton = find('Gary Payton', 1996);
  assert.ok(payton.values.perimeterD >= 95 && payton.values.steal >= 95, 'Payton: elite on the perimeter');
  assert.ok(payton.values.block < 50 && payton.values.interiorD < 70);
  const gobert = find('Rudy Gobert', 2020);
  assert.ok(gobert.values.interiorD >= 95 && gobert.values.block >= 90, 'Gobert: elite at the rim');
  assert.ok(gobert.values.perimeterD < 75 && gobert.values.steal < 65);
  const wallace = find('Ben Wallace', 2004);
  assert.ok(wallace.values.interiorD >= 95 && wallace.values.perimeterD < 75);
});

test('shooters and non-shooters', () => {
  assert.equal(find('Stephen Curry', 2016).values.threePoint, 99);
  assert.ok(find("Shaquille O'Neal", 2001).values.threePoint < 45);
  assert.ok(find("Shaquille O'Neal", 2001).values.freeThrow < 45, 'real FT% drives Free Throw');
  // 2015-16 Brook Lopez barely shot threes; his later range does not count for that card.
  assert.ok(find('Brook Lopez', 2016).values.threePoint <= 62);
  assert.ok(find('Brook Lopez', 2027).values.threePoint >= 75);
  // 2K27's classic Oscar shoots threes even though his era had no line.
  assert.ok(find('Oscar Robertson', 1971).values.threePoint >= 80);
});

test('heights read like a roster', () => {
  assert.equal(formatHeight(find('Muggsy Bogues', 1993).heightIn), `5'3"`);
  assert.equal(formatHeight(find("Shaquille O'Neal", 2001).heightIn), `7'1"`);
  assert.equal(formatHeight(null), null);
});
