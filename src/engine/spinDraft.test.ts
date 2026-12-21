import test from 'node:test';
import assert from 'node:assert/strict';
import { AVAILABLE_2K_YEARS, BASE_PLAYERS, TEAM_META } from '../data/players';
import {
  getEligibleSquads,
  groupPlayerSquads,
  pickBestCandidateForCpu,
  spinTeamAndYear,
} from './spinDraft';

test('BASE_PLAYERS has zero duplicate IDs, zero 1-card squads, and covers all 32 franchises', () => {
  const seenIds = new Set<string>();
  for (const card of BASE_PLAYERS) {
    assert.equal(seenIds.has(card.id), false, `Duplicate card id found: ${card.id}`);
    seenIds.add(card.id);
  }

  const allSquadsOnePlus = groupPlayerSquads(BASE_PLAYERS, 1);
  const multiSquads = groupPlayerSquads(BASE_PLAYERS, 2);
  assert.equal(
    allSquadsOnePlus.length,
    multiSquads.length,
    'Every (Team, Year) squad should have at least 2 players'
  );
  assert.ok(multiSquads.length >= 100, `Expected >= 100 multi-player squads, got ${multiSquads.length}`);

  const activeTeams = new Set(multiSquads.map((s) => s.teamAbbr));
  for (const abbr of Object.keys(TEAM_META)) {
    assert.ok(activeTeams.has(abbr), `Franchise ${abbr} missing multi-player Spin Draft squad`);
  }
});

test('iconic historic squads & stars (Russell, Wilt, West, Moses, Dirk, Wade, Bosh, Carmelo) are present', () => {
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const requiredSquads: Array<[string, number, string]> = [
    ['BOS', 1965, 'Bill Russell Celtics'],
    ['PHI', 1967, 'Wilt Chamberlain 76ers'],
    ['MIL', 1971, 'Kareem & Oscar Bucks'],
    ['LAL', 1972, 'West & Wilt Lakers'],
    ['PHI', 1983, 'Moses Malone & Dr. J 76ers'],
    ['BOS', 1986, '1985-86 Larry Bird Celtics'],
    ['LAL', 1987, 'Showtime Magic Lakers'],
    ['DAL', 2011, 'Dirk Nowitzki Mavericks'],
    ['MIA', 2006, 'Dwyane Wade & Shaq Heat'],
    ['MIA', 2013, 'LeBron, Wade & Bosh Heat'],
    ['NYK', 2015, 'Carmelo Anthony Knicks'],
  ];

  for (const [abbr, yr, label] of requiredSquads) {
    assert.ok(
      squads.some((s) => s.teamAbbr === abbr && s.year === yr && s.playerIds.length >= 3),
      `${label} (${abbr} ${yr}) should be present with >= 3 players`
    );
  }

  const names = new Set(BASE_PLAYERS.map((p) => p.name));
  for (const star of [
    'Bill Russell',
    'Wilt Chamberlain',
    'Jerry West',
    'Moses Malone',
    'Julius Erving',
    'Dirk Nowitzki',
    'Dwyane Wade',
    'Chris Bosh',
    'Carmelo Anthony',
  ]) {
    assert.ok(names.has(star), `${star} must be present in BASE_PLAYERS`);
  }
});

test('getEligibleSquads strictly excludes historic squads when includeHistoric is false', () => {
  const eligible = getEligibleSquads(
    BASE_PLAYERS,
    false,
    [...AVAILABLE_2K_YEARS],
    new Set(),
    new Set()
  );
  assert.ok(eligible.length >= 45);
  assert.equal(
    eligible.some((s) => s.isHistoric),
    false,
    'No historic squads should appear when includeHistoric is false'
  );
});

test('spinTeamAndYear returns cards strictly belonging to the spun Team and Year', () => {
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  let step = 0;
  const fakeRng = () => {
    step += 1;
    return (step * 0.37) % 1;
  };

  for (let i = 0; i < 15; i++) {
    const outcome = spinTeamAndYear(
      BASE_PLAYERS,
      true,
      [...AVAILABLE_2K_YEARS],
      new Set(),
      new Set(),
      fakeRng
    );
    assert.ok(outcome !== null);
    assert.ok(outcome.candidateIds.length >= 2);
    for (const id of outcome.candidateIds) {
      const card = playersMap[id];
      assert.equal(card.teamAbbr, outcome.teamAbbr);
      assert.equal(card.year, outcome.year);
    }
  }
});

test('spinTeamAndYear prevents recent team repeats on turns and re-spins', () => {
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  const recentTeams: string[] = [];

  // Run 8 consecutive spins with rng returning 0 every time — recentTeams anti-repeat must rotate 8 distinct teams
  for (let i = 0; i < 8; i++) {
    const spin = spinTeamAndYear(
      BASE_PLAYERS,
      true,
      [...AVAILABLE_2K_YEARS],
      new Set(),
      new Set(),
      () => 0,
      undefined,
      recentTeams
    );
    assert.ok(spin);
    assert.equal(
      recentTeams.includes(spin.teamAbbr),
      false,
      `Expected no repeat team during spin #${i + 1}, got ${spin.teamAbbr}`
    );
    recentTeams.push(spin.teamAbbr);
  }

  // Re-spin with excludeTeamAbbr avoids landing on the same franchise even across another year
  const first = recentTeams[0];
  const reroll = spinTeamAndYear(
    BASE_PLAYERS,
    true,
    [...AVAILABLE_2K_YEARS],
    new Set(),
    new Set(),
    () => 0,
    `${first}_2015`,
    [],
    first
  );
  assert.ok(reroll);
  assert.notEqual(reroll.teamAbbr, first, 'Re-spin must change franchise when other teams exist');

  // CPU already has Kobe Bryant ('kobe_02'), should pick another LAL 2008 card (not kobe_08)
  const lal08Ids = ['kobe_08', 'pgasol_08', 'odom_08', 'bynum_08'];
  const cpuPick = pickBestCandidateForCpu(lal08Ids, playersMap, ['kobe_02']);
  assert.ok(cpuPick);
  assert.notEqual(cpuPick.name, 'Kobe Bryant');
});

test('6 screenshot squads (LAL 2015/2018, TOR 2020, ATL 2015, GSW 2007, DET 2004) are complete', () => {
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));

  assert.equal(byKey.get('LAL_2015')?.playerIds.length, 9);
  assert.equal(byKey.get('LAL_2018')?.playerIds.length, 10);
  assert.equal(byKey.get('TOR_2020')?.playerIds.length, 11);
  assert.equal(byKey.get('ATL_2015')?.playerIds.length, 8);
  assert.equal(byKey.get('GSW_2007')?.playerIds.length, 8);
  assert.ok((byKey.get('DET_2004')?.playerIds.length ?? 0) >= 6);

  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  assert.equal(playersMap['div_kobe_lal_2015']?.ovr, 89);
  assert.equal(playersMap['div_ithomas_lal_2018']?.ovr, 89);
  assert.equal(playersMap['div_siakam_tor_2020']?.ovr, 87);
  assert.equal(playersMap['div_carroll_atl_2015']?.ovr, 78);
  assert.equal(playersMap['div_bdavis_gsw_2007']?.ovr, 88);
  assert.equal(playersMap['div_okur_det_2004']?.ovr, 76);
});

test('11 new screenshot squads and Prime Charles Barkley (PHX 1993 97 & PHI 1990 96) are present', () => {
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  // Prime Charles Barkley
  assert.equal(playersMap['barkley_93']?.ovr, 97);
  assert.equal(playersMap['barkley_93']?.teamAbbr, 'PHX');
  assert.equal(playersMap['barkley_93']?.year, 1993);
  assert.ok((byKey.get('PHX_1993')?.playerIds.length ?? 0) >= 8);

  assert.equal(playersMap['scr_barkley_phi_1990']?.ovr, 96);
  assert.equal(playersMap['scr_barkley_phi_1990']?.teamAbbr, 'PHI');
  assert.equal(playersMap['scr_barkley_phi_1990']?.year, 1990);
  assert.equal(byKey.get('PHI_1990')?.playerIds.length, 6);

  // All 11 screenshot squads
  assert.equal(byKey.get('PHX_2003')?.playerIds.length, 6);
  assert.ok((byKey.get('POR_2000')?.playerIds.length ?? 0) >= 6);
  assert.equal(byKey.get('MIL_1985')?.playerIds.length, 8);
  assert.equal(byKey.get('CHA_1993')?.playerIds.length, 6);
  assert.equal(byKey.get('LAL_1971')?.playerIds.length, 6);
  assert.ok((byKey.get('NYK_1999')?.playerIds.length ?? 0) >= 5);
  assert.equal(byKey.get('NYK_2012')?.playerIds.length, 7);
  assert.equal(byKey.get('POR_1991')?.playerIds.length, 7);
  assert.equal(byKey.get('WAS_2007')?.playerIds.length, 8);
  assert.equal(byKey.get('CHI_2019')?.playerIds.length, 9);
  assert.equal(byKey.get('DAL_2016')?.playerIds.length, 10);

  assert.equal(playersMap['scr_marion_phx_2003']?.ovr, 86);
  assert.equal(playersMap['scr_ssmith_por_2000']?.ovr, 82);
  assert.equal(playersMap['scr_moncrief_mil_1985']?.ovr, 90);
  assert.equal(playersMap['scr_mourning_cha_1993']?.ovr, 86);
  assert.equal(playersMap['scr_west_lal_1971']?.ovr, 95);
  assert.equal(playersMap['scr_kthomas_nyk_1999']?.ovr, 75);
  assert.equal(playersMap['scr_carmelo_nyk_2012']?.ovr, 91);
  assert.equal(playersMap['scr_drexler_por_1991']?.ovr, 90);
  assert.equal(playersMap['scr_arenas_was_2007']?.ovr, 91);
  assert.equal(playersMap['scr_markkanen_chi_2019']?.ovr, 82);
  assert.equal(playersMap['scr_dirk_dal_2016']?.ovr, 84);
});

test('global player exclusivity blocks any version of an already drafted player for both teams', () => {
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  // Team A has Kevin Durant (OKC 2015). Team B is spun 2018 GSW where durant_2k18 is highest-rated.
  const gsw18Ids = BASE_PLAYERS.filter((p) => p.teamAbbr === 'GSW' && p.year === 2018).map((p) => p.id);
  const okcKd = playersMap['durant_2k15'];
  assert.ok(okcKd, 'Expected durant_2k15 card');
  assert.ok(gsw18Ids.includes('durant_2k18'), 'Expected durant_2k18 in GSW 2018');

  const cpuPick = pickBestCandidateForCpu(gsw18Ids, playersMap, [], [okcKd.id]);
  assert.ok(cpuPick);
  assert.notEqual(cpuPick.name, 'Kevin Durant', 'CPU must not draft any KD if opponent already drafted KD');

  // If every unpicked member of a 2-player squad is blocked by name globally, getEligibleSquads excludes that squad
  const customPlayers = [
    { ...okcKd, id: 'kd_a', teamAbbr: 'TST', year: 2020 },
    { ...okcKd, id: 'kd_b', name: 'Kevin Durant', teamAbbr: 'TST', year: 2020 },
    { ...playersMap['scr_moncrief_mil_1985'], id: 'moncrief_ok', teamAbbr: 'OKK', year: 1985 },
    { ...playersMap['scr_cummings_mil_1985'], id: 'cummings_ok', teamAbbr: 'OKK', year: 1985 },
  ];
  const eligible = getEligibleSquads(
    customPlayers,
    true,
    [2020],
    new Set(),
    new Set(['Kevin Durant'])
  );
  assert.equal(eligible.some((sq) => sq.teamAbbr === 'TST'), false);
  assert.equal(eligible.some((sq) => sq.teamAbbr === 'OKK'), true);
});

test('NBA 2K14 option and all 14 newly added screenshot squads are present and eligible', () => {
  assert.ok((AVAILABLE_2K_YEARS as readonly number[]).includes(2014));
  assert.equal(AVAILABLE_2K_YEARS.length, 17);

  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  assert.equal(byKey.get('DAL_2015')?.playerIds.length, 9);
  assert.equal(byKey.get('BOS_2015')?.playerIds.length, 8);
  assert.equal(byKey.get('CHI_2015')?.playerIds.length, 9);
  assert.equal(byKey.get('BKN_2015')?.playerIds.length, 7);
  assert.equal(byKey.get('CHA_2015')?.playerIds.length, 5);
  assert.equal(byKey.get('CLE_2015')?.playerIds.length, 8);
  assert.equal(byKey.get('DEN_2015')?.playerIds.length, 8);
  assert.equal(byKey.get('HOU_2015')?.playerIds.length, 5);
  assert.equal(byKey.get('LAC_2015')?.playerIds.length, 8);
  assert.equal(byKey.get('MIN_2014')?.playerIds.length, 5);
  assert.equal(byKey.get('IND_2014')?.playerIds.length, 8);
  assert.equal(byKey.get('TOR_2014')?.playerIds.length, 5);
  assert.equal(byKey.get('SAS_2005')?.playerIds.length, 6);
  assert.equal(byKey.get('DET_1989')?.playerIds.length, 6);

  assert.equal(playersMap['k15_lebron_cle']?.ovr, 98);
  assert.equal(playersMap['k15_drose_chi']?.ovr, 88);
  assert.equal(playersMap['k14_bynum_ind']?.ovr, 86);
  assert.equal(playersMap['k14_klove_min']?.ovr, 88);
  assert.equal(playersMap['k14_lowry_tor']?.ovr, 82);
  assert.equal(playersMap['scr_duncan_sas_2005']?.ovr, 98);
  assert.equal(playersMap['scr_aguirre_det_1989']?.ovr, 82);

  // When Historic is OFF and only 2014 is selected, 2K14 squads (MIN, IND, TOR) are eligible and Historic SAS 2014 is excluded
  const k14Only = getEligibleSquads(BASE_PLAYERS, false, [2014], new Set(), new Set());
  assert.equal(k14Only.length, 3);
  assert.deepEqual(
    k14Only.map((s) => s.key).sort(),
    ['IND_2014', 'MIN_2014', 'TOR_2014']
  );
});

test('NBA 2K9, 2K12, 2K13 options and all 13 newly added screenshot squads are present and eligible', () => {
  for (const yr of [2009, 2012, 2013, 2027]) {
    assert.ok((AVAILABLE_2K_YEARS as readonly number[]).includes(yr), `Expected ${yr} in AVAILABLE_2K_YEARS`);
  }
  assert.equal(AVAILABLE_2K_YEARS.length, 17);

  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  // NBA 2K13 (8 teams)
  assert.equal(byKey.get('DEN_2013')?.playerIds.length, 6);
  assert.equal(byKey.get('GSW_2013')?.playerIds.length, 8);
  assert.equal(byKey.get('HOU_2013')?.playerIds.length, 5);
  assert.equal(byKey.get('LAC_2013')?.playerIds.length, 7);
  assert.equal(byKey.get('MIN_2013')?.playerIds.length, 5);
  assert.equal(byKey.get('NYK_2013')?.playerIds.length, 7);
  assert.equal(byKey.get('ATL_2013')?.playerIds.length, 4);
  assert.equal(byKey.get('PHX_2013')?.playerIds.length, 5);

  // NBA 2K12 (1 team) & NBA 2K17 (1 team)
  assert.equal(byKey.get('CHI_2012')?.playerIds.length, 6);
  assert.equal(byKey.get('LAL_2012')?.playerIds.length, 8);
  assert.equal(byKey.get('LAL_2013')?.playerIds.length, 9);
  assert.equal(byKey.get('UTA_2017')?.playerIds.length, 10); // + Ingles, Exum

  // NBA 2K9 (3 teams)
  assert.equal(byKey.get('UTA_2009')?.playerIds.length, 6);
  assert.equal(byKey.get('LAC_2009')?.playerIds.length, 5);
  assert.equal(byKey.get('PHI_2009')?.playerIds.length, 5);

  // Key spot-check ratings from screenshots
  assert.equal(playersMap['k13_iguodala_den']?.ovr, 87);
  assert.equal(playersMap['k13_curry_gsw']?.ovr, 88);
  assert.equal(playersMap['k13_harden_hou']?.ovr, 88); // Feb 2013 update
  assert.equal(playersMap['k13_cp3_lac']?.ovr, 94);
  assert.equal(playersMap['k13_klove_min']?.ovr, 89);
  assert.equal(playersMap['carmelo_13']?.ovr, 92);
  assert.equal(playersMap['k13_jkidd_nyk']?.ovr, 80);
  assert.equal(playersMap['k13_jsmith_atl']?.ovr, 87);
  assert.equal(playersMap['k13_gortat_phx']?.ovr, 80);
  assert.equal(playersMap['k12_drose_chi']?.ovr, 92);
  assert.equal(playersMap['k17_favors_uta']?.ovr, 79); // 2K17 in-season update (launch 85)
  assert.equal(playersMap['k17_hayward_uta']?.ovr, 88);
  assert.equal(playersMap['k17_gobert_uta']?.ovr, 84);
  assert.equal(playersMap['k9_deron_uta']?.ovr, 94);
  assert.equal(playersMap['k9_bdavis_lac']?.ovr, 89);
  assert.equal(playersMap['k9_brand_phi']?.ovr, 92);

  // Historic OFF filtering isolates non-historic 2K9/2K12/2K13 squads cleanly
  const k9Only = getEligibleSquads(BASE_PLAYERS, false, [2009], new Set(), new Set());
  assert.deepEqual(
    k9Only.map((s) => s.key).sort(),
    ['LAC_2009', 'PHI_2009', 'UTA_2009']
  );

  const k12Only = getEligibleSquads(BASE_PLAYERS, false, [2012], new Set(), new Set());
  assert.deepEqual(
    k12Only.map((s) => s.key).sort(),
    ['CHI_2012', 'LAL_2012']
  );

  const k13Only = getEligibleSquads(BASE_PLAYERS, false, [2013], new Set(), new Set());
  assert.deepEqual(
    k13Only.map((s) => s.key).sort(),
    ['ATL_2013', 'DEN_2013', 'GSW_2013', 'HOU_2013', 'LAC_2013', 'LAL_2013', 'MIN_2013', 'NYK_2013', 'PHX_2013']
  );
});

test('Ceiling 85 mode restricts Spin & CPU drafting strictly to players rated 85 OVR and under', () => {
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  const pickedSet = new Set<string>();
  const pickedNames = new Set<string>();
  const rosterA: string[] = [];
  const rosterB: string[] = [];

  for (let pickIdx = 0; pickIdx < 26; pickIdx++) {
    const turnRoster = pickIdx % 2 === 0 ? rosterA : rosterB;
    const outcome = spinTeamAndYear(
      BASE_PLAYERS,
      false,
      [...AVAILABLE_2K_YEARS],
      pickedSet,
      pickedNames,
      () => ((pickIdx * 0.31 + 0.07) % 1),
      undefined,
      [],
      undefined,
      undefined,
      85
    );
    assert.ok(outcome, `Ceiling 85 spin pick ${pickIdx + 1} should return an eligible squad`);
    assert.ok(
      outcome.candidateIds.some((id) => playersMap[id].ovr <= 85 && !pickedNames.has(playersMap[id].name)),
      `Spun squad ${outcome.teamAbbr} ${outcome.year} must include at least one <= 85 OVR player`
    );

    const chosen = pickBestCandidateForCpu(
      outcome.candidateIds,
      playersMap,
      turnRoster,
      [...rosterA, ...rosterB],
      false,
      85
    );
    assert.ok(chosen, `CPU should always find a <= 85 OVR pick at turn ${pickIdx + 1}`);
    assert.ok(chosen.ovr <= 85, `Picked ${chosen.name} (${chosen.ovr} OVR) exceeded Ceiling 85 cap`);
    turnRoster.push(chosen.id);
    pickedSet.add(chosen.id);
    pickedNames.add(chosen.name);
  }

  assert.equal(rosterA.length, 13);
  assert.equal(rosterB.length, 13);
});

test('Ceiling 80 mode restricts Spin & CPU drafting strictly to players rated 80 OVR and under', () => {
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  const pickedSet = new Set<string>();
  const pickedNames = new Set<string>();
  const rosterA: string[] = [];
  const rosterB: string[] = [];

  for (let pickIdx = 0; pickIdx < 26; pickIdx++) {
    const turnRoster = pickIdx % 2 === 0 ? rosterA : rosterB;
    const outcome = spinTeamAndYear(
      BASE_PLAYERS,
      false,
      [...AVAILABLE_2K_YEARS],
      pickedSet,
      pickedNames,
      () => ((pickIdx * 0.29 + 0.13) % 1),
      undefined,
      [],
      undefined,
      undefined,
      80
    );
    assert.ok(outcome, `Ceiling 80 spin pick ${pickIdx + 1} should return an eligible squad`);
    assert.ok(
      outcome.candidateIds.some((id) => playersMap[id].ovr <= 80 && !pickedNames.has(playersMap[id].name)),
      `Spun squad ${outcome.teamAbbr} ${outcome.year} must include at least one <= 80 OVR player`
    );

    const chosen = pickBestCandidateForCpu(
      outcome.candidateIds,
      playersMap,
      turnRoster,
      [...rosterA, ...rosterB],
      false,
      80
    );
    assert.ok(chosen, `CPU should always find a <= 80 OVR pick at turn ${pickIdx + 1}`);
    assert.ok(chosen.ovr <= 80, `Picked ${chosen.name} (${chosen.ovr} OVR) exceeded Ceiling 80 cap`);
    turnRoster.push(chosen.id);
    pickedSet.add(chosen.id);
    pickedNames.add(chosen.name);
  }

  assert.equal(rosterA.length, 13);
  assert.equal(rosterB.length, 13);
});

test('NBA 2K27 option, updated 2K27 rosters, and classic 1977/1986 squads are complete and eligible', () => {
  assert.ok((AVAILABLE_2K_YEARS as readonly number[]).includes(2027));
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  assert.equal(byKey.get('ATL_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('BOS_2027')?.playerIds.length, 9);
  assert.equal(byKey.get('DAL_2027')?.playerIds.length, 8);
  assert.equal(byKey.get('CHA_2027')?.playerIds.length, 8);
  assert.equal(byKey.get('CHI_2027')?.playerIds.length, 5);
  assert.equal(byKey.get('CLE_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('DEN_2027')?.playerIds.length, 6);
  assert.equal(byKey.get('DET_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('GSW_2027')?.playerIds.length, 6);
  assert.equal(byKey.get('HOU_2027')?.playerIds.length, 5);
  assert.equal(byKey.get('MIN_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('NYK_2027')?.playerIds.length, 5);
  assert.equal(byKey.get('SAC_2027')?.playerIds.length, 6);
  assert.equal(byKey.get('SAS_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('UTA_2027')?.playerIds.length, 5);
  assert.equal(byKey.get('LAL_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('TOR_2027')?.playerIds.length, 6);
  assert.equal(byKey.get('MIA_2027')?.playerIds.length, 7);
  assert.equal(byKey.get('POR_2027')?.playerIds.length, 5);
  assert.equal(byKey.get('PHI_2027')?.playerIds.length, 6);
  assert.equal(byKey.get('WAS_2027')?.playerIds.length, 6);
  assert.equal(byKey.get('POR_1977')?.playerIds.length, 5);
  assert.equal(byKey.get('CHI_1986')?.playerIds.length, 5);

  // Spot-check ratings, combo positions & editions
  assert.equal(playersMap['k27_jjohnson_atl']?.ovr, 86);
  assert.equal(playersMap['k27_tatum_bos']?.ovr, 95);
  assert.equal(playersMap['k27_flagg_dal']?.ovr, 90);
  assert.equal(playersMap['k27_knueppel_cha']?.ovr, 84);
  assert.equal(playersMap['k27_npowell_chi']?.ovr, 83);
  assert.equal(playersMap['k27_mitchell_cle']?.ovr, 92);
  assert.equal(playersMap['k27_durant_hou']?.ovr, 92);
  assert.equal(playersMap['k27_edwards_min']?.ovr, 95);
  assert.equal(playersMap['k27_brunson_nyk']?.ovr, 95);
  assert.equal(playersMap['k27_wemby_sas']?.ovr, 98);
  assert.equal(playersMap['k27_castle_sas']?.ovr, 88);
  assert.equal(playersMap['k27_fox_sas']?.ovr, 80);
  assert.equal(playersMap['k27_juchampagnie_sas']?.ovr, 80);
  assert.equal(playersMap['k27_jjj_uta']?.ovr, 86);
  assert.equal(playersMap['k27_doncic_lal']?.ovr, 97);
  assert.equal(playersMap['k27_kawhi_tor']?.ovr, 93);
  assert.equal(playersMap['k27_murrayboyles_tor']?.ovr, 80);
  assert.equal(playersMap['k27_giannis_mia']?.ovr, 97);
  assert.equal(playersMap['k27_larsson_mia']?.ovr, 78);
  assert.equal(playersMap['k27_avdija_por']?.ovr, 89);
  assert.equal(playersMap['k27_maxey_phi']?.ovr, 93);
  assert.equal(playersMap['k27_adavis_was']?.ovr, 92);
  assert.equal(playersMap['k27_sabonis_sac']?.ovr, 86);
  assert.equal(playersMap['k27_jokic_den']?.ovr, 95);
  assert.equal(playersMap['k27_cunningham_det']?.ovr, 95);
  assert.equal(playersMap['k27_curry_gsw']?.ovr, 95);
  assert.equal(playersMap['scr_walton_por_1977']?.ovr, 97);
  assert.equal(playersMap['scr_jordan_chi_1986']?.ovr, 90);
  assert.equal(playersMap['k27_doncic_lal']?.editionLabel, '2K27');

  // Filtering exclusively to 2027 with Historic OFF isolates all 21 NBA 2K27 squads cleanly
  const k27Only = getEligibleSquads(BASE_PLAYERS, false, [2027], new Set(), new Set());
  assert.deepEqual(
    k27Only.map((s) => s.key).sort(),
    [
      'ATL_2027',
      'BKN_2027',
      'BOS_2027',
      'CHA_2027',
      'CHI_2027',
      'CLE_2027',
      'DAL_2027',
      'DEN_2027',
      'DET_2027',
      'GSW_2027',
      'HOU_2027',
      'IND_2027',
      'LAC_2027',
      'LAL_2027',
      'MEM_2027',
      'MIA_2027',
      'MIL_2027',
      'MIN_2027',
      'NOP_2027',
      'NYK_2027',
      'OKC_2027',
      'ORL_2027',
      'PHI_2027',
      'PHX_2027',
      'POR_2027',
      'SAC_2027',
      'SAS_2027',
      'TOR_2027',
      'UTA_2027',
      'WAS_2027',
    ]
  );
});

test('1958 St. Louis Hawks and 5 classic screenshot rosters are complete and properly rated', () => {
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  assert.equal(byKey.get('STL_1958')?.playerIds.length, 5);
  assert.equal(byKey.get('LAL_1965')?.playerIds.length, 5);
  assert.equal(byKey.get('LAL_1971')?.playerIds.length, 6);
  assert.equal(byKey.get('LAL_2001')?.playerIds.length, 5);
  assert.equal(byKey.get('LAL_2004')?.playerIds.length, 5);
  assert.equal(byKey.get('ATL_1986')?.playerIds.length, 5);
  assert.equal(byKey.get('CLE_1990')?.playerIds.length, 5);
  assert.equal(byKey.get('CHI_1989')?.playerIds.length, 5);

  // St. Louis Hawks 1958 checks
  const pettit = playersMap['stl_pettit_1958'];
  assert.equal(pettit?.ovr, 96);
  assert.ok(pettit.playmaking < 70 && pettit.inside >= 94 && pettit.rebounding >= 95);
  assert.equal(playersMap['stl_hagan_1958']?.ovr, 91);
  assert.equal(playersMap['stl_macauley_1958']?.ovr, 80);
  assert.equal(playersMap['stl_martin_1958']?.ovr, 76);
  assert.equal(playersMap['stl_mcmahon_1958']?.ovr, 75);

  // Classic screenshot spots
  assert.equal(playersMap['scr_west_lal_1965']?.ovr, 93);
  assert.equal(playersMap['scr_kobe_lal_2004']?.ovr, 96);
  assert.equal(playersMap['kobe_01']?.ovr, 98);
  assert.equal(playersMap['shaq_01']?.ovr, 97);
  assert.equal(playersMap['hgrant_01']?.ovr, 80);
  assert.equal(playersMap['scr_wilkins_atl_1986']?.ovr, 90);
  assert.equal(playersMap['scr_price_cle_1990']?.ovr, 89);
  assert.equal(playersMap['scr_jordan_chi_1989']?.ovr, 97);
});

test('all 9 Turn-10 classic and modern rosters (MIA 97, PHI 77/89, BOS 57, GSW 17, MNL 50, DEN 85, DAL 26, NYK 72) are complete', () => {
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const byKey = new Map(squads.map((s) => [`${s.teamAbbr}_${s.year}`, s]));
  const playersMap = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  assert.equal(byKey.get('MIA_1997')?.playerIds.length, 5);
  assert.equal(byKey.get('PHI_1977')?.playerIds.length, 5);
  assert.equal(byKey.get('PHI_1989')?.playerIds.length, 5);
  assert.equal(byKey.get('BOS_1957')?.playerIds.length, 5);
  assert.equal(byKey.get('GSW_2017')?.playerIds.length, 6);
  assert.equal(byKey.get('MNL_1950')?.playerIds.length, 5);
  assert.equal(byKey.get('DEN_1985')?.playerIds.length, 5);
  assert.equal(byKey.get('DAL_2026')?.playerIds.length, 5);
  assert.equal(byKey.get('NYK_1972')?.playerIds.length, 6);

  assert.equal(playersMap['scr_mourning_mia_1997']?.ovr, 93);
  assert.equal(playersMap['scr_erving_phi_1977']?.ovr, 94);
  assert.equal(playersMap['scr_barkley_phi_1989']?.ovr, 97);
  assert.equal(playersMap['scr_cousy_bos_1957']?.ovr, 96);
  assert.equal(playersMap['scr_russell_bos_1957']?.ovr, 94);
  assert.equal(playersMap['scr_durant_gsw_2017']?.ovr, 98);
  assert.equal(playersMap['scr_mikan_mnl_1950']?.ovr, 98);
  assert.equal(playersMap['scr_english_den_1985']?.ovr, 95);
  assert.equal(playersMap['scr_kyrie_dal_2026']?.ovr, 90);
  assert.equal(playersMap['scr_flagg_dal_2026']?.ovr, 88);
  assert.equal(playersMap['scr_frazier_nyk_1972']?.ovr, 92);

  // Historic OFF includes 2017 GSW and 2026 DAL, while excluding classic squads
  const eligible2017Modern = getEligibleSquads(BASE_PLAYERS, false, [2017], new Set(), new Set());
  assert.ok(eligible2017Modern.some((s) => s.key === 'GSW_2017'));
  const eligible2026Modern = getEligibleSquads(BASE_PLAYERS, false, [2026], new Set(), new Set());
  assert.ok(eligible2026Modern.some((s) => s.key === 'DAL_2026'));
});

test('spin fairness: every team-season is equally likely (no one-season franchise bias)', () => {
  const squads = groupPlayerSquads(BASE_PLAYERS, 2);
  const years = [...new Set(squads.filter((s) => !s.isHistoric).map((s) => s.year))];
  let seed = 12345;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const hits = new Map<string, number>();
  const spins = 60000;
  for (let i = 0; i < spins; i++) {
    const o = spinTeamAndYear(BASE_PLAYERS, true, years, new Set(), new Set(), rng);
    assert.ok(o);
    const k = `${o.teamAbbr}_${o.year}`;
    hits.set(k, (hits.get(k) ?? 0) + 1);
  }
  const fair = spins / squads.length;
  // The 2001-02 Nets (NJN's only season) used to come up ~7x a fair share.
  assert.ok((hits.get('NJN_2002') ?? 0) < fair * 1.4, `NJN_2002 ${hits.get('NJN_2002')} vs fair ${fair}`);
  const lakers = squads.filter((s) => s.teamAbbr === 'LAL').map((s) => hits.get(s.key) ?? 0);
  assert.ok(Math.min(...lakers) > fair * 0.6, 'each Lakers season gets a fair share too');
  assert.equal(hits.size, squads.length, 'every team-season can come up');
});
