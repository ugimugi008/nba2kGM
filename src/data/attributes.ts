/**
 * Detailed attributes behind each card's five ratings, plus height and weight.
 * The numbers live in attributeRows.ts (generated, ~115 KB) and load on demand.
 */

export const ATTRIBUTE_ORDER = [
  'finishing',
  'postControl',
  'midRange',
  'threePoint',
  'freeThrow',
  'ballHandle',
  'passAccuracy',
  'vision',
  'perimeterD',
  'interiorD',
  'steal',
  'block',
  'offReb',
  'defReb',
  'speed',
  'strength',
  'vertical',
  'stamina',
] as const;
export type AttributeKey = (typeof ATTRIBUTE_ORDER)[number];

export type RatingGroupKey = 'inside' | 'shooting' | 'playmaking' | 'defense' | 'rebounding';

export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  finishing: 'Finishing',
  postControl: 'Post Game',
  midRange: 'Mid-Range',
  threePoint: 'Three-Point',
  freeThrow: 'Free Throw',
  ballHandle: 'Ball Handle',
  passAccuracy: 'Pass Accuracy',
  vision: 'Court Vision',
  perimeterD: 'Perimeter D',
  interiorD: 'Interior D',
  steal: 'Steal',
  block: 'Block',
  offReb: 'Offensive Reb',
  defReb: 'Defensive Reb',
  speed: 'Speed',
  strength: 'Strength',
  vertical: 'Vertical',
  stamina: 'Stamina',
};

/** The five ratings every card shows, and the attributes each one is made of. */
export const RATING_GROUPS: { key: RatingGroupKey; label: string; parts: AttributeKey[] }[] = [
  { key: 'inside', label: 'Inside Scoring', parts: ['finishing', 'postControl'] },
  { key: 'shooting', label: 'Shooting', parts: ['midRange', 'threePoint', 'freeThrow'] },
  { key: 'playmaking', label: 'Playmaking', parts: ['ballHandle', 'passAccuracy', 'vision'] },
  { key: 'defense', label: 'Defense', parts: ['perimeterD', 'interiorD', 'steal', 'block'] },
  { key: 'rebounding', label: 'Rebounding', parts: ['offReb', 'defReb'] },
];

export const PHYSICAL_PARTS: AttributeKey[] = ['speed', 'strength', 'vertical', 'stamina'];

export interface CardAttributes {
  values: Record<AttributeKey, number>;
  heightIn: number | null;
  weightLb: number | null;
  /** Where the shape came from: NBA 2K27's own attributes, or the player's real stats. */
  source: '2K27' | 'stats';
}

export function decodeAttributeRow(row: string): CardAttributes | null {
  const [digits, h, w, src] = row.split('|');
  if (!digits || digits.length !== ATTRIBUTE_ORDER.length * 2) return null;
  const values = {} as Record<AttributeKey, number>;
  ATTRIBUTE_ORDER.forEach((key, i) => {
    values[key] = Number(digits.slice(i * 2, i * 2 + 2));
  });
  const heightIn = Number(h);
  const weightLb = Number(w);
  return {
    values,
    heightIn: Number.isFinite(heightIn) && heightIn > 0 ? heightIn : null,
    weightLb: Number.isFinite(weightLb) && weightLb > 0 ? weightLb : null,
    source: src === 'k' ? '2K27' : 'stats',
  };
}

/** 81 → 6'9" */
export function formatHeight(inches: number | null | undefined): string | null {
  if (!inches) return null;
  return `${Math.floor(inches / 12)}'${inches % 12}"`;
}
