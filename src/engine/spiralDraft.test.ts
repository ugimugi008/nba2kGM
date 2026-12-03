import test from 'node:test';
import assert from 'node:assert/strict';
import { AVAILABLE_2K_YEARS, BASE_PLAYERS } from '../data/players';
import { canDraftInSpiral, getSpiralTierProgress, SPIRAL_SLOT_CAPS } from './spiralDraft';
import { pickBestCandidateForCpu, spinTeamAndYear } from './spinDraft';
import { PlayerCard } from '../types/game';

const playersMap: Record<string, PlayerCard> = Object.fromEntries(
  BASE_PLAYERS.map((p) => [p.id, p])
);

test('Spiral tier caps enforce 1x95+, 2x<=94, 2x<=89, 4x<=85, 4x<=79 (13 slots)', () => {
  assert.equal(SPIRAL_SLOT_CAPS.length, 13);

  // One 95+ allowed, second 95+ blocked
  assert.equal(canDraftInSpiral([], 99), true);
  assert.equal(canDraftInSpiral([98], 95), false);

  // With a 98 drafted, up to two 94s allowed, third 94 blocked
  assert.equal(canDraftInSpiral([98, 94], 93), true);
  assert.equal(canDraftInSpiral([98, 94, 93], 90), false);

  // With 95+ (1), <=94 (2), and <=89 (2) filled, an 85 fits while an 86 is blocked
  assert.equal(canDraftInSpiral([98, 94, 91, 89, 88], 85), true);
  assert.equal(canDraftInSpiral([98, 94, 91, 89, 88], 86), false);

  // Full valid 13-man Spiral roster passes, 14th pick rejected
  const fullSpiral = [98, 94, 91, 89, 87, 85, 84, 83, 81, 79, 78, 76, 74];
  assert.equal(canDraftInSpiral(fullSpiral.slice(0, 12), 74), true);
  assert.equal(canDraftInSpiral(fullSpiral, 70), false);

  // Lower-rated cards can fill open higher-tier slots cleanly
  const lowHeavy = [78, 77, 76, 75, 75, 74, 73, 72];
  assert.equal(canDraftInSpiral(lowHeavy, 79), true);
  assert.equal(canDraftInSpiral(lowHeavy, 96), true);

  const progress = getSpiralTierProgress([98, 93, 87, 85, 77]);
  assert.deepEqual(
    progress.map((b) => [b.id, b.used, b.capacity]),
    [
      ['t95', 1, 1],
      ['t94', 1, 2],
      ['t89', 1, 2],
      ['t85', 1, 4],
      ['t79', 1, 4],
    ]
  );
});

test('CPU and Spin engine respect Spiral tier limits across a full 13-player draft', () => {
  const cpuRoster: string[] = [];
  const pickedSet = new Set<string>();
  const pickedNames = new Set<string>();

  for (let round = 0; round < 13; round++) {
    const cpuOvrs = cpuRoster.map((id) => playersMap[id].ovr);
    const spin = spinTeamAndYear(
      BASE_PLAYERS,
      true,
      [...AVAILABLE_2K_YEARS],
      pickedSet,
      pickedNames,
      () => ((round * 0.29 + 0.13) % 1),
      undefined,
      [],
      undefined,
      cpuOvrs
    );
    assert.ok(spin, `Spin round ${round + 1} should always find an eligible Spiral squad`);

    const pick = pickBestCandidateForCpu(
      spin.candidateIds,
      playersMap,
      cpuRoster,
      [],
      true
    );
    assert.ok(pick, `CPU should find a valid Spiral pick in round ${round + 1}`);
    cpuRoster.push(pick.id);
    pickedSet.add(pick.id);
    pickedNames.add(pick.name);
  }

  const finalOvrs = cpuRoster.map((id) => playersMap[id].ovr).sort((a, b) => b - a);
  assert.equal(finalOvrs.length, 13);
  for (let i = 0; i < 13; i++) {
    assert.ok(
      finalOvrs[i] <= SPIRAL_SLOT_CAPS[i],
      `Slot ${i + 1} OVR ${finalOvrs[i]} exceeded Spiral cap ${SPIRAL_SLOT_CAPS[i]}`
    );
  }
});
