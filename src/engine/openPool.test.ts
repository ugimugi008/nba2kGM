import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AVAILABLE_2K_YEARS, BASE_PLAYERS } from '../data/players';
import { buildOpenPoolIds } from './openPool';

const byId = new Map(BASE_PLAYERS.map((p) => [p.id, p]));

test('open pool with Historic on holds both historic and 2K-era cards', () => {
  const ids = buildOpenPoolIds(BASE_PLAYERS, { includeHistoric: true, selectedYears: [...AVAILABLE_2K_YEARS] });
  const cards = ids.map((id) => byId.get(id)!);
  const historic = cards.filter((c) => c.isHistoric).length;
  assert.ok(historic > 100, `historic ${historic}`);
  assert.ok(cards.length - historic > 100, `modern ${cards.length - historic}`);
  assert.equal(cards.length, BASE_PLAYERS.length);
});

test('open pool with Historic off holds only 2K-era cards from the chosen editions', () => {
  const years = [...AVAILABLE_2K_YEARS].slice(0, 3);
  const ids = buildOpenPoolIds(BASE_PLAYERS, { includeHistoric: false, selectedYears: years });
  const cards = ids.map((id) => byId.get(id)!);
  assert.ok(cards.length > 30);
  assert.ok(cards.every((c) => !c.isHistoric));
});

test('randomized open pool mixes eras too', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ids = buildOpenPoolIds(BASE_PLAYERS, {
    includeHistoric: true, selectedYears: [...AVAILABLE_2K_YEARS], randomizePool: true, random,
  });
  const cards = ids.map((id) => byId.get(id)!);
  assert.equal(cards.length, 44);
  assert.ok(cards.some((c) => c.isHistoric) && cards.some((c) => !c.isHistoric));
});
