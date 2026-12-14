import { ATTRIBUTE_ROWS } from '../data/attributeRows';
import { decodeAttributeRow, type CardAttributes } from '../data/attributes';

/**
 * Card attributes for display. The data ships with the game (the sim engine needs it on
 * both players' screens before tip-off), so this is a plain lookup.
 */
const cache = new Map<string, CardAttributes | null>();

export function getCardAttributes(cardId: string): CardAttributes | null {
  if (!cache.has(cardId)) {
    const row = ATTRIBUTE_ROWS[cardId];
    cache.set(cardId, row ? decodeAttributeRow(row) : null);
  }
  return cache.get(cardId) ?? null;
}

/** Kept as a hook so components don't change if the data ever loads lazily again. */
export function useCardAttributes(): (cardId: string) => CardAttributes | null {
  return getCardAttributes;
}
