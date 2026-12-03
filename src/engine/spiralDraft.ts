/**
 * Spiral Draft Mode Rules:
 * A 13-man roster consists of 13 tier-capped slots:
 * - 1 player rated 95 and above (max OVR 99)
 * - 2 players rated 94 and below (max OVR 94)
 * - 2 players rated 89 and below (max OVR 89)
 * - 4 players rated 85 and below (max OVR 85)
 * - 4 players rated 79 and below (max OVR 79)
 *
 * Lower-rated players can legally fill an open higher tier slot if all
 * lower-cap slots are full, while higher-rated players can never exceed
 * the total slots available at or above their rating.
 */
export const SPIRAL_SLOT_CAPS = [
  99,
  94, 94,
  89, 89,
  85, 85, 85, 85,
  79, 79, 79, 79,
] as const;

export interface SpiralTierBucket {
  id: 't95' | 't94' | 't89' | 't85' | 't79';
  label: string;
  maxOvr: number;
  capacity: number;
  used: number;
}

/**
 * Checks whether adding a player of `candidateOvr` to an existing roster
 * of OVRs remains valid within the 13-slot Spiral tier ceilings.
 */
export function canDraftInSpiral(
  currentRosterOvrs: number[],
  candidateOvr: number
): boolean {
  if (currentRosterOvrs.length >= SPIRAL_SLOT_CAPS.length) return false;
  const combinedDesc = [...currentRosterOvrs, candidateOvr].sort((a, b) => b - a);
  for (let i = 0; i < combinedDesc.length; i++) {
    if (combinedDesc[i] > SPIRAL_SLOT_CAPS[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Assigns each drafted player greedily (lowest OVR first) to the tightest
 * matching Spiral tier bucket so the UI clearly reflects remaining budget.
 */
export function getSpiralTierProgress(rosterOvrs: number[]): SpiralTierBucket[] {
  const buckets: SpiralTierBucket[] = [
    { id: 't95', label: '95+', maxOvr: 99, capacity: 1, used: 0 },
    { id: 't94', label: '≤94', maxOvr: 94, capacity: 2, used: 0 },
    { id: 't89', label: '≤89', maxOvr: 89, capacity: 2, used: 0 },
    { id: 't85', label: '≤85', maxOvr: 85, capacity: 4, used: 0 },
    { id: 't79', label: '≤79', maxOvr: 79, capacity: 4, used: 0 },
  ];

  // Match lowest OVR first against tightest bucket (t79 -> t85 -> t89 -> t94 -> t95)
  const tightOrder = [buckets[4], buckets[3], buckets[2], buckets[1], buckets[0]];
  const sortedAsc = [...rosterOvrs].sort((a, b) => a - b);

  for (const ovr of sortedAsc) {
    const slot = tightOrder.find((b) => b.used < b.capacity && ovr <= b.maxOvr);
    if (slot) {
      slot.used += 1;
    }
  }

  return buckets;
}
