import type { PlayerCard } from '../types/game';
import { ATTRIBUTE_ROWS } from '../data/attributeRows';
import { ATTRIBUTE_ORDER, decodeAttributeRow, type AttributeKey, type CardAttributes } from '../data/attributes';

const cache = new Map<string, CardAttributes>();

/** Typical height by position, for a card with no height on file. */
const POSITION_HEIGHT: Record<string, number> = { PG: 74, SG: 77, SF: 79, PF: 81, C: 83 };

/** A card with no attribute row (shouldn't happen): every part equals its group's rating. */
function fallback(card: PlayerCard): CardAttributes {
  const v = {} as Record<AttributeKey, number>;
  const set = (keys: AttributeKey[], value: number) => keys.forEach((k) => (v[k] = Math.max(25, Math.min(99, value))));
  set(['finishing', 'postControl'], card.inside);
  set(['midRange', 'threePoint', 'freeThrow'], card.shooting);
  set(['ballHandle', 'passAccuracy', 'vision'], card.playmaking);
  set(['perimeterD', 'interiorD', 'steal', 'block'], card.defense);
  set(['offReb', 'defReb'], card.rebounding);
  set(['speed', 'strength', 'vertical', 'stamina'], 70);
  return { values: v, heightIn: POSITION_HEIGHT[card.pos] ?? 79, weightLb: 215, source: 'stats' };
}

/** The card's detailed attributes (always available: the data ships with the engine). */
export function attributesOf(card: PlayerCard): CardAttributes {
  let a = cache.get(card.id);
  if (!a) {
    const row = ATTRIBUTE_ROWS[card.id];
    a = (row && decodeAttributeRow(row)) || fallback(card);
    cache.set(card.id, a);
  }
  return a;
}

/** Attributes lowered by an out-of-position penalty (skills only; body and stamina stay). */
export function penalizedAttributes(card: PlayerCard, penalty: number): CardAttributes {
  const base = attributesOf(card);
  if (penalty <= 0) return base;
  const values = { ...base.values };
  for (const k of ATTRIBUTE_ORDER) {
    if (k === 'speed' || k === 'strength' || k === 'vertical' || k === 'stamina') continue;
    values[k] = Math.max(25, values[k] - penalty);
  }
  return { ...base, values };
}
