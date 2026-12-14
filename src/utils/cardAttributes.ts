import { useEffect, useState } from 'react';
import { decodeAttributeRow, type CardAttributes } from '../data/attributes';

/** Attribute rows load once, on first use, as their own chunk. */
let rows: Record<string, string> | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const cache = new Map<string, CardAttributes | null>();

function load(): Promise<void> {
  if (!loading) {
    loading = import('../data/attributeRows').then((mod) => {
      rows = mod.ATTRIBUTE_ROWS;
      listeners.forEach((fn) => fn());
    });
  }
  return loading;
}

export function getCardAttributes(cardId: string): CardAttributes | null {
  if (!rows) return null;
  if (!cache.has(cardId)) {
    const row = rows[cardId];
    cache.set(cardId, row ? decodeAttributeRow(row) : null);
  }
  return cache.get(cardId) ?? null;
}

/** Returns a lookup that re-renders the component once the attribute data has arrived. */
export function useCardAttributes(): (cardId: string) => CardAttributes | null {
  const [, setReady] = useState(Boolean(rows));
  useEffect(() => {
    if (rows) return;
    const fn = () => setReady(true);
    listeners.add(fn);
    void load();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return getCardAttributes;
}
