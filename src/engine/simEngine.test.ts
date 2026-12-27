import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../data/players';
import {
  canPlayPosition,
  formatPlayerPositions,
  getEffectiveOvr,
  getPositionMismatchPenalty,
} from '../data/positions';
import { PlayerCard, TeamLineup } from '../types/game';
import {
  computeUnitFit,
  buildDefaultLineup,
  computeTeamChemistry,
  generateAlternatingDraftOrder,
  generateSnakeDraftOrder,
  simulateMatchup,
} from './simEngine';
import { attributesOf } from './playerAttributes';

const playersMap: Record<string, PlayerCard> = Object.fromEntries(
  BASE_PLAYERS.map((p) => [p.id, p])
);

test('1-by-1 alternating draft order yields strict A, B, A, B picks (13 per team)', () => {
  const order = generateAlternatingDraftOrder('A', 26);
  assert.equal(order.length, 26);
  assert.equal(order.filter((t) => t === 'A').length, 13);
  assert.equal(order.filter((t) => t === 'B').length, 13);
  assert.deepEqual(order.slice(0, 6), ['A', 'B', 'A', 'B', 'A', 'B']);
});

test('snake draft order helper remains balanced (13 per team)', () => {
  const order = generateSnakeDraftOrder('A', 26);
  assert.equal(order.length, 26);
  assert.equal(order.filter((t) => t === 'A').length, 13);
  assert.equal(order.filter((t) => t === 'B').length, 13);
  assert.deepEqual(order.slice(0, 4), ['A', 'B', 'B', 'A']);
});

test('buildDefaultLineup assigns 5 starters, 8 bench, and 240 total minutes', () => {
  const rosterIds = BASE_PLAYERS.slice(0, 13).map((p) => p.id);
  const lineup = buildDefaultLineup(rosterIds, playersMap);
  assert.equal(lineup.starters.length, 5);
  assert.equal(lineup.bench.length, 8);
  const totalMin = Object.values(lineup.minutes).reduce((a, b) => a + b, 0);
  assert.equal(totalMin, 240);
});

test('computeTeamChemistry rewards balanced floor-spacing & playmaking over iso-heavy squads', () => {
  const balancedIds = [
    'curry_2k16',
    'klay_2k16',
    'kawhi_2k19',
    'draymond_2k16',
    'jokic_2k25',
    ...BASE_PLAYERS.slice(10, 18).map((p) => p.id),
  ];
  const balancedLineup = buildDefaultLineup(balancedIds, playersMap);
  const balancedChem = computeTeamChemistry(balancedLineup, playersMap);

  const cloggedRoster = [
    'shaq_01',
    'ben_wallace_04',
    'rodman_96',
    'gobert_2k20',
    'wilt_67',
    ...BASE_PLAYERS.slice(20, 28).map((p) => p.id),
  ];
  const cloggedLineup: TeamLineup = {
    starters: cloggedRoster.slice(0, 5),
    bench: cloggedRoster.slice(5, 13),
    minutes: {
      shaq_01: 44,
      ben_wallace_04: 44,
      rodman_96: 44,
      gobert_2k20: 44,
      wilt_67: 44,
      ...Object.fromEntries(cloggedRoster.slice(5, 13).map((id, i) => [id, i === 0 ? 20 : 0])),
    },
    locked: false,
  };
  const cloggedChem = computeTeamChemistry(cloggedLineup, playersMap);

  assert.ok(
    balancedChem.chemistryScore > cloggedChem.chemistryScore + 15,
    `Expected balanced (${balancedChem.chemistryScore}) > clogged (${cloggedChem.chemistryScore})`
  );
});

test('non-3PT historic bigs (Shaq, Wilt, Russell, Gobert) attempt 0 three-pointers', () => {
  const teamA = [
    'cp3_2k15',
    'jordan_96',
    'pippen_96',
    'duncan_03',
    'shaq_01',
    'wilt_67',
    'russell_65',
    'gobert_2k20',
    'kidd_02',
    'allen_06',
    'pierce_08',
    'garnett_04',
    'ben_wallace_04',
  ];
  const teamB = [
    'curry_2k16',
    'klay_2k16',
    'lebron_2k18',
    'giannis_2k25',
    'jokic_2k25',
    'durant_2k18',
    'kawhi_2k19',
    'sga_2k26',
    'luka_2k25',
    'tatum_2k25',
    'edwards_2k26',
    'ad_2k24',
    'wembanyama_2k26',
  ];

  const lineupA = buildDefaultLineup(teamA, playersMap);
  const lineupB = buildDefaultLineup(teamB, playersMap);

  const result = simulateMatchup(teamA, lineupA, teamB, lineupB, playersMap, 123456);
  const shaqStats = result.finalBoxScores.find((b) => b.playerId === 'shaq_01');
  const duncanStats = result.finalBoxScores.find((b) => b.playerId === 'duncan_03');
  assert.ok(shaqStats, 'Shaq should appear in box score');
  assert.equal(shaqStats!.tpa, 0, 'Shaq must never attempt 3-pointers');
  assert.ok((duncanStats?.tpa ?? 0) <= 1, 'Duncan should barely ever shoot 3s');
});

test('simulateMatchup is 100% deterministic for a given seed across devices', () => {
  const teamA = BASE_PLAYERS.slice(0, 13).map((p) => p.id);
  const teamB = BASE_PLAYERS.slice(13, 26).map((p) => p.id);
  const lineupA = buildDefaultLineup(teamA, playersMap);
  const lineupB = buildDefaultLineup(teamB, playersMap);

  const run1 = simulateMatchup(teamA, lineupA, teamB, lineupB, playersMap, 987654321);
  const run2 = simulateMatchup(teamA, lineupA, teamB, lineupB, playersMap, 987654321);

  assert.equal(run1.finalScoreA, run2.finalScoreA);
  assert.equal(run1.finalScoreB, run2.finalScoreB);
  assert.equal(run1.events.length, run2.events.length);
  assert.equal(run1.mvp.playerId, run2.mvp.playerId);
  assert.notEqual(run1.finalScoreA, run1.finalScoreB, 'Tiebreaker guarantees clear winner');
});

test('elite defense lowers opponent shooting efficiency compared to weak defense', () => {
  const eliteOffense = [
    'curry_2k16',
    'harden_2k19',
    'durant_2k18',
    'dirk_11',
    'jokic_2k25',
    ...BASE_PLAYERS.slice(0, 8).map((p) => p.id),
  ];
  const lockDefense = [
    'payton_96',
    'jordan_96',
    'kawhi_2k17',
    'duncan_03',
    'hakeem_94',
    'pippen_96',
    'garnett_04',
    'ben_wallace_04',
    'jrue_2k21',
    'dwhite_2k25',
    'ad_2k20',
    'gobert_2k20',
    'russell_65',
  ];
  const weakDefense = [
    'nash_07',
    'lillard_2k20',
    'carmelo_2k15',
    'dirk_11',
    'cousins_2k16',
    'kyrie_2k18',
    'maxey_2k25',
    'haliburton_2k24',
    'morant_2k22',
    'brunson_2k24',
    'harden_2k19',
    'luka_2k22',
    'mitchell_2k23',
  ];

  const offLineup = buildDefaultLineup(eliteOffense, playersMap);
  const lockLineup = buildDefaultLineup(lockDefense, playersMap);
  const weakLineup = buildDefaultLineup(weakDefense, playersMap);

  let ptsVsLock = 0;
  let ptsVsWeak = 0;
  for (let s = 1; s <= 5; s++) {
    ptsVsLock += simulateMatchup(eliteOffense, offLineup, lockDefense, lockLineup, playersMap, s * 101).finalScoreA;
    ptsVsWeak += simulateMatchup(eliteOffense, offLineup, weakDefense, weakLineup, playersMap, s * 101).finalScoreA;
  }

  assert.ok(
    ptsVsWeak > ptsVsLock,
    `Expected offense to score more vs weak D (${ptsVsWeak}) than lockdown D (${ptsVsLock})`
  );
});

test('secondary positions support versatile stars across LineupLab & Chemistry', () => {
  const lebron = playersMap['lebron_2k16'];
  const magic = playersMap['magic_87'];
  const kyrie = playersMap['kyrie_2k18'];

  assert.ok(canPlayPosition(lebron, 'PG') && canPlayPosition(lebron, 'PF'));
  assert.ok(canPlayPosition(magic, 'PF') && canPlayPosition(magic, 'C'));
  assert.ok(canPlayPosition(kyrie, 'SG'));
  assert.ok(formatPlayerPositions(kyrie).includes('SG'));

  // Roster without a primary PG should slot Magic or LeBron into PG cleanly without Out-of-Position Friction
  const noNaturalPgIds = [
    'lebron_2k16', // SF / PG·SG·PF
    'jordan_96',   // SG
    'bird_86',     // SF
    'dirk_11',     // PF
    'russell_65',  // C
    'kobe_08',
    'wade_09',
    'bosh_13',
    'carmelo_2k15',
    'pippen_96',
    'mchale_86',
    'garnett_04',
    'moses_83',
  ];
  const lineup = buildDefaultLineup(noNaturalPgIds, playersMap);
  const chem = computeTeamChemistry(lineup, playersMap);
  assert.equal(
    chem.modifiers.some((m) => m.label === 'Out-of-Position Penalty'),
    false,
    'Versatile LeBron/Jordan/Bird/Dirk/Russell lineup should not trigger Out-of-Position Penalty'
  );
});

test('out-of-position starters drop -3 OVR (1 slot off) or -4 OVR (2+ slots off) and reduce team ratings', () => {
  const curry = playersMap['curry_2k16'];
  const gobert = playersMap['gobert_2k20'];

  // Curry is PG / SG -> 0 at PG/SG, -3 at SF, -4 at PF/C
  assert.equal(getPositionMismatchPenalty(curry, 'PG'), 0);
  assert.equal(getPositionMismatchPenalty(curry, 'SG'), 0);
  assert.equal(getPositionMismatchPenalty(curry, 'SF'), 3);
  assert.equal(getPositionMismatchPenalty(curry, 'PF'), 4);
  assert.equal(getPositionMismatchPenalty(curry, 'C'), 4);
  assert.equal(getEffectiveOvr(curry, 'C'), curry.ovr - 4);

  // Gobert is pure C -> 0 at C, -3 at PF, -4 at SF/SG/PG
  assert.equal(getPositionMismatchPenalty(gobert, 'C'), 0);
  assert.equal(getPositionMismatchPenalty(gobert, 'PF'), 3);
  assert.equal(getPositionMismatchPenalty(gobert, 'PG'), 4);
  assert.equal(getEffectiveOvr(gobert, 'PF'), gobert.ovr - 3);

  const naturalIds = [
    'curry_2k16', // PG
    'klay_2k16',  // SG
    'kawhi_2k19', // SF
    'duncan_03',  // PF
    'shaq_01',    // C
    ...BASE_PLAYERS.slice(15, 23).map((p) => p.id),
  ];
  const naturalLineup = buildDefaultLineup(naturalIds, playersMap);
  const naturalChem = computeTeamChemistry(naturalLineup, playersMap);

  // Swap Curry (PG -> C, -4) and Shaq (C -> PG, -4)
  const swappedLineup: TeamLineup = {
    ...naturalLineup,
    starters: ['shaq_01', 'klay_2k16', 'kawhi_2k19', 'duncan_03', 'curry_2k16'],
  };
  const swappedChem = computeTeamChemistry(swappedLineup, playersMap);

  assert.ok(
    swappedChem.modifiers.some((m) => m.label === 'Out-of-Position Penalty' && m.detail.includes('-4')),
    'Out-of-Position Penalty modifier should list -4 OVR drop'
  );
  assert.ok(
    swappedChem.offenseRating < naturalChem.offenseRating,
    `Expected swapped offense (${swappedChem.offenseRating}) < natural (${naturalChem.offenseRating})`
  );
  assert.ok(
    swappedChem.chemistryScore < naturalChem.chemistryScore,
    `Expected swapped chemistry (${swappedChem.chemistryScore}) < natural (${naturalChem.chemistryScore})`
  );
});

test('realistic NBA stats: PF/C starters grab strong rebounds and high-scoring stars score 24+ PPG', () => {
  const teamA = [
    'curry_2k16',
    'klay_2k16',
    'kawhi_2k19',
    'duncan_03',
    'shaq_01',
    'cp3_2k15',
    'iguodala_2k16',
    'aldridge_2k16',
    'bogut_2k16',
    'livingston_2k16',
    'barnes_2k16',
    'looney_2k22',
    'patton_15' in playersMap ? 'patton_15' : 'garnett_04',
  ];
  const teamB = [
    'luka_2k25',
    'kyrie_2k24',
    'durant_2k18',
    'giannis_2k25',
    'jokic_2k25',
    'brunson_2k24',
    'dwhite_2k25',
    'tatum_2k25',
    'banchero_2k25',
    'ad_2k24',
    'jrue_2k21',
    'kcp_2k20' in playersMap ? 'kcp_2k20' : 'div_kcp_lal_2018',
    'div_zubac_lal_2018',
  ];

  const lineupA = buildDefaultLineup(teamA, playersMap);
  const lineupB = buildDefaultLineup(teamB, playersMap);

  let shaqReb = 0;
  let jokicReb = 0;
  let duncanReb = 0;
  let maxScorerSum = 0;
  // Average over a larger set of seeds to reduce short-run rebounding variance.
  const games = 120;

  for (let i = 1; i <= games; i++) {
    const res = simulateMatchup(teamA, lineupA, teamB, lineupB, playersMap, 5000 + i * 77);
    shaqReb += res.finalBoxScores.find((b) => b.playerId === 'shaq_01')?.reb ?? 0;
    jokicReb += res.finalBoxScores.find((b) => b.playerId === 'jokic_2k25')?.reb ?? 0;
    duncanReb += res.finalBoxScores.find((b) => b.playerId === 'duncan_03')?.reb ?? 0;
    maxScorerSum += Math.max(...res.finalBoxScores.map((b) => b.pts));
  }

  const avgShaqReb = shaqReb / games;
  const avgJokicReb = jokicReb / games;
  const avgDuncanReb = duncanReb / games;
  const avgTopScorerPts = maxScorerSum / games;

  assert.ok(avgShaqReb >= 9, `Expected Shaq avg REB >= 9, got ${avgShaqReb.toFixed(1)}`);
  assert.ok(avgJokicReb >= 9, `Expected Jokic avg REB >= 9, got ${avgJokicReb.toFixed(1)}`);
  assert.ok(avgDuncanReb >= 8, `Expected Duncan avg REB >= 8, got ${avgDuncanReb.toFixed(1)}`);
  assert.ok(
    avgTopScorerPts >= 24,
    `Expected leading scorer avg PTS >= 24, got ${avgTopScorerPts.toFixed(1)}`
  );
});

test('realistic NBA assists and real-world season free throws shape box scores', () => {
  const teamA = [
    'curry_2k16', // 91% FT
    'klay_2k16',
    'kawhi_2k19',
    'duncan_03',
    'shaq_01',    // 51% FT
    'cp3_2k15',   // elite passer
    'iguodala_2k16',
    'aldridge_2k16',
    'bogut_2k16',
    'livingston_2k16',
    'barnes_2k16',
    'looney_2k22',
    'garnett_04',
  ];
  const teamB = [
    'luka_2k25',
    'kyrie_2k24',
    'durant_2k18',
    'giannis_2k25',
    'jokic_2k25',
    'brunson_2k24',
    'dwhite_2k25',
    'tatum_2k25',
    'banchero_2k25',
    'ad_2k24',
    'jrue_2k21',
    'div_kcp_lal_2018',
    'div_zubac_lal_2018',
  ];

  const lineupA = buildDefaultLineup(teamA, playersMap);
  const lineupB = buildDefaultLineup(teamB, playersMap);

  let teamAAstTotal = 0;
  let teamBAstTotal = 0;
  let teamAFtaTotal = 0;
  let teamBFtaTotal = 0;
  let curryFtm = 0;
  let curryFta = 0;
  let shaqFtm = 0;
  let shaqFta = 0;
  let ftEventCount = 0;
  const games = 12;

  for (let i = 1; i <= games; i++) {
    const res = simulateMatchup(teamA, lineupA, teamB, lineupB, playersMap, 9000 + i * 131);
    const boxesA = res.finalBoxScores.filter((b) => b.team === 'A');
    const boxesB = res.finalBoxScores.filter((b) => b.team === 'B');
    teamAAstTotal += boxesA.reduce((s, b) => s + b.ast, 0);
    teamBAstTotal += boxesB.reduce((s, b) => s + b.ast, 0);
    teamAFtaTotal += boxesA.reduce((s, b) => s + b.fta, 0);
    teamBFtaTotal += boxesB.reduce((s, b) => s + b.fta, 0);

    const curry = boxesA.find((b) => b.playerId === 'curry_2k16');
    const shaq = boxesA.find((b) => b.playerId === 'shaq_01');
    curryFtm += curry?.ftm ?? 0;
    curryFta += curry?.fta ?? 0;
    shaqFtm += shaq?.ftm ?? 0;
    shaqFta += shaq?.fta ?? 0;
    ftEventCount += res.events.filter((e) => e.headline.includes('FT') || e.subtext.includes('season FT')).length;
  }

  const avgTeamAst = (teamAAstTotal + teamBAstTotal) / (games * 2);
  const avgTeamFta = (teamAFtaTotal + teamBFtaTotal) / (games * 2);
  const curryPct = curryFta > 0 ? curryFtm / curryFta : 0;
  const shaqPct = shaqFta > 0 ? shaqFtm / shaqFta : 0;

  assert.ok(avgTeamAst >= 22 && avgTeamAst <= 38, `Expected realistic team APG (22-38), got ${avgTeamAst.toFixed(1)}`);
  assert.ok(avgTeamFta >= 14, `Expected realistic team FTA (>=14), got ${avgTeamFta.toFixed(1)}`);
  assert.ok(ftEventCount >= games, 'Expected play-by-play free throw events in simulated games');
  assert.ok(curryFta >= 25 && shaqFta >= 30, `Expected high sample FTs (Curry ${curryFta}, Shaq ${shaqFta})`);
  assert.ok(
    curryPct > shaqPct + 0.25,
    `Expected Curry season FT% (${(curryPct * 100).toFixed(1)}%) well above Shaq (${(shaqPct * 100).toFixed(1)}%)`
  );
});


test('second chances: offensive rebounds extend possessions and reward good rebounders at every position', () => {
  // Same 13 players twice; one copy rebounds +15 at every position, everything else identical.
  const base = BASE_PLAYERS.filter((p) => p.ovr >= 78 && p.ovr <= 86).slice(0, 13);
  const strong = base.map((p) => ({ ...p, id: `${p.id}__glass`, rebounding: Math.min(99, p.rebounding + 15) }));
  const weak = base.map((p) => ({ ...p, id: `${p.id}__soft` }));
  const map: Record<string, PlayerCard> = Object.fromEntries([...strong, ...weak].map((p) => [p.id, p]));
  const strongIds = strong.map((p) => p.id);
  const weakIds = weak.map((p) => p.id);
  const ls = buildDefaultLineup(strongIds, map);
  const lw = buildDefaultLineup(weakIds, map);

  let orbStrong = 0, orbWeak = 0, scStrong = 0, scWeak = 0, margin = 0;
  const games = 120;
  for (let i = 0; i < games; i++) {
    const r = simulateMatchup(strongIds, ls, weakIds, lw, map, 4242 + i * 17);
    orbStrong += r.offRebA;
    orbWeak += r.offRebB;
    scStrong += r.secondChancePtsA;
    scWeak += r.secondChancePtsB;
    margin += r.finalScoreA - r.finalScoreB;
    // Totals stay consistent: second-chance points are part of the final score.
    assert.ok(r.secondChancePtsA <= r.finalScoreA && r.secondChancePtsB <= r.finalScoreB);
  }
  assert.ok(orbStrong / games > orbWeak / games + 2, `OREB strong ${orbStrong / games} vs weak ${orbWeak / games}`);
  assert.ok(scStrong > scWeak, 'better rebounders score more second-chance points');
  assert.ok(margin / games > 1.5, `better rebounding team should win on average (avg margin ${margin / games})`);
  const avgOrb = (orbStrong + orbWeak) / (2 * games);
  assert.ok(avgOrb >= 8 && avgOrb <= 16, `OREB per team should look like the NBA, got ${avgOrb}`);
});

test('attributes drive the box score: rim protectors block, ball hawks steal, five bigs lack spacing', () => {
  const ids = (names: [string, number][]) =>
    names.map(([n, y]) => {
      const cs = BASE_PLAYERS.filter((p) => p.name === n);
      assert.ok(cs.length, n);
      return cs.sort((a, b) => Math.abs(a.year - y) - Math.abs(b.year - y))[0].id;
    });
  const teamA = ids([['Gary Payton', 1996], ['Reggie Miller', 1998], ['Scottie Pippen', 1996], ['Dennis Rodman', 1996], ["Shaquille O'Neal", 2001], ['Steve Nash', 2007], ['Manu Ginobili', 2005], ['Ben Wallace', 2004], ['Dirk Nowitzki', 2007], ['Mark Price', 1989]]);
  const teamB = ids([['Stephen Curry', 2016], ['Klay Thompson', 2016], ['Kawhi Leonard', 2016], ['Kevin Garnett', 2005], ['Dwight Howard', 2009], ['Chris Paul', 2015], ['Ray Allen', 2005], ['Jason Kidd', 2002], ['Draymond Green', 2016], ['Rudy Gobert', 2020]]);
  const la = buildDefaultLineup(teamA, playersMap);
  const lb = buildDefaultLineup(teamB, playersMap);
  const sum: Record<string, { stl: number; blk: number }> = {};
  for (let i = 0; i < 60; i++) {
    const r = simulateMatchup(teamA, la, teamB, lb, playersMap, 31337 + i);
    for (const b of r.finalBoxScores) {
      sum[b.playerId] ??= { stl: 0, blk: 0 };
      sum[b.playerId].stl += b.stl;
      sum[b.playerId].blk += b.blk;
    }
  }
  const [payton, , , , shaq] = teamA;
  const howard = teamB[4];
  const curry = teamB[0];
  assert.ok(sum[shaq].blk > 4 * sum[payton].blk + 20, 'Shaq blocks far more than Payton');
  assert.ok(sum[howard].blk > 3 * sum[curry].blk + 20, 'Howard blocks far more than Curry');
  assert.ok(sum[payton].stl > sum[shaq].stl * 1.8, 'Payton steals far more than Shaq');

  const fit = (names: [string, number][]) =>
    computeUnitFit(ids(names).map((id) => ({ card: playersMap[id], a: attributesOf(playersMap[id]).values })));
  const bigs = fit([["Shaquille O'Neal", 2001], ['Dwight Howard', 2009], ['Rudy Gobert', 2020], ['Ben Wallace', 2004], ['Dikembe Mutombo', 1995]]);
  const warriors = fit([['Stephen Curry', 2016], ['Klay Thompson', 2016], ['Kevin Durant', 2018], ['Draymond Green', 2016], ['Andrew Bogut', 2016]]);
  assert.equal(bigs.shooters, 0);
  assert.ok(bigs.spacingDelta < 0 && bigs.turnoverDelta > 0, 'five bigs: no spacing, nobody to run the offense');
  assert.ok(warriors.shooters >= 3 && warriors.spacingDelta > 0 && warriors.turnoverDelta <= 0);
  assert.ok(bigs.rimProtection > 90);
});

test('game flow: real pace, personal fouls, fast breaks, post-ups and passing', () => {
  const ids = (names: [string, number][]) =>
    names.map(([n, y]) => BASE_PLAYERS.filter((p) => p.name === n).sort((a, b) => Math.abs(a.year - y) - Math.abs(b.year - y))[0].id);
  const teamA = ids([['Steve Nash', 2007], ['Kobe Bryant', 2008], ['Scottie Pippen', 1996], ['Tim Duncan', 2003], ["Shaquille O'Neal", 2001], ['Jason Kidd', 2002], ['Ray Allen', 2005], ['Ben Wallace', 2004], ['Manu Ginobili', 2005], ['Dennis Rodman', 1996]]);
  const teamB = ids([['Magic Johnson', 1987], ['Michael Jordan', 1996], ['Larry Bird', 1986], ['Karl Malone', 1997], ['Hakeem Olajuwon', 1994], ['John Stockton', 1995], ['Reggie Miller', 1998], ['Dikembe Mutombo', 1995], ['Clyde Drexler', 1995], ['Kevin McHale', 1987]]);
  const la = buildDefaultLineup(teamA, playersMap);
  const lb = buildDefaultLineup(teamB, playersMap);
  let fast = 0, paint = 0, poss = 0, pf = 0, ast = 0, fgm = 0, posts = 0, doubles = 0, maxPf = 0, games = 0;
  for (let i = 0; i < 40; i++) {
    const r = simulateMatchup(teamA, la, teamB, lb, playersMap, 777000 + i);
    games++;
    fast += (r.fastBreakPtsA ?? 0) + (r.fastBreakPtsB ?? 0);
    paint += (r.paintPtsA ?? 0) + (r.paintPtsB ?? 0);
    poss += (r.possessionsA ?? 0) + (r.possessionsB ?? 0);
    assert.ok(Math.abs((r.possessionsA ?? 0) - (r.possessionsB ?? 0)) <= 4, 'possessions alternate');
    for (const b of r.finalBoxScores) {
      pf += b.pf ?? 0;
      maxPf = Math.max(maxPf, b.pf ?? 0);
      ast += b.ast;
      fgm += b.fgm;
    }
    posts += r.events.filter((e) => e.headline.includes('post-up')).length;
    doubles += r.events.filter((e) => e.headline.includes('double')).length;
    // Events run forward in time within each quarter.
    for (let q = 1; q <= 4; q++) {
      const clocks = r.events.filter((e) => e.quarter === q).map((e) => e.clockSeconds);
      for (let k = 1; k < clocks.length; k++) assert.ok(clocks[k] <= clocks[k - 1], `Q${q} clock runs down`);
    }
  }
  const perTeam = (x: number) => x / (games * 2);
  assert.ok(perTeam(poss) > 90 && perTeam(poss) < 112, `pace ${perTeam(poss)}`);
  assert.ok(perTeam(pf) > 15 && perTeam(pf) < 26, `fouls ${perTeam(pf)}`);
  assert.ok(maxPf <= 6, 'nobody passes six fouls');
  assert.ok(perTeam(fast) > 4, `fast-break points ${perTeam(fast)}`);
  assert.ok(perTeam(paint) > 30, `paint points ${perTeam(paint)}`);
  assert.ok(ast / fgm > 0.5 && ast / fgm < 0.72, `assisted share ${ast / fgm}`);
  assert.ok(posts > 20, `post-up baskets show in the feed: ${posts}`);
  assert.ok(doubles > 3, `double-teams show in the feed: ${doubles}`);
});
