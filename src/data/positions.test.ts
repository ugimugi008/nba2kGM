import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from './players';
import { canPlayPosition, formatPlayerPositions, getPlayerPositions } from './positions';

test('Giannis, Harden, and Jimmy Butler match authentic NBA 2K combo positions across all cards', () => {
  const giannisCards = BASE_PLAYERS.filter((p) => p.name === 'Giannis Antetokounmpo');
  assert.ok(giannisCards.length > 0);
  for (const g of giannisCards) {
    assert.ok(canPlayPosition(g, 'PG'), `${g.id} should be able to play PG`);
    assert.ok(canPlayPosition(g, 'SF'), `${g.id} should be able to play SF`);
    assert.ok(canPlayPosition(g, 'PF'), `${g.id} should be able to play PF`);
    assert.ok(canPlayPosition(g, 'C'), `${g.id} should be able to play C`);
  }

  const hardenCards = BASE_PLAYERS.filter((p) => p.name === 'James Harden');
  assert.ok(hardenCards.length >= 4);
  for (const h of hardenCards) {
    assert.ok(canPlayPosition(h, 'PG'), `${h.id} should play PG`);
    assert.ok(canPlayPosition(h, 'SG'), `${h.id} should play SG`);
    assert.equal(canPlayPosition(h, 'SF'), false, `${h.id} should NOT be PG/SF`);
  }

  const butlerCards = BASE_PLAYERS.filter((p) => p.name === 'Jimmy Butler');
  assert.ok(butlerCards.length >= 4);
  for (const b of butlerCards) {
    assert.ok(canPlayPosition(b, 'PF'), `${b.id} should be able to play PF`);
    assert.ok(canPlayPosition(b, 'SF'), `${b.id} should play SF`);
    assert.ok(canPlayPosition(b, 'SG'), `${b.id} should play SG`);
  }
});

test('all multi-card combo players retain consistent dual-position eligibility regardless of primary pos', () => {
  const checks: Array<[string, Array<'PG' | 'SG' | 'SF' | 'PF' | 'C'>]> = [
    ['Kyrie Irving', ['PG', 'SG']],
    ['Paul George', ['SF', 'PF', 'SG']],
    ['Tracy McGrady', ['SG', 'SF', 'PG']],
    ['Tyrese Maxey', ['PG', 'SG']],
    ['Serge Ibaka', ['PF', 'C']],
    ['Pau Gasol', ['PF', 'C']],
    ['Domantas Sabonis', ['C', 'PF']],
    ['Carmelo Anthony', ['SF', 'PF']],
    ['Amar\'e Stoudemire', ['PF', 'C']],
    ['Bradley Beal', ['SG', 'PG']],
    ['Chauncey Billups', ['PG', 'SG']],
    ['CJ McCollum', ['SG', 'PG']],
    ['DeMar DeRozan', ['SG', 'SF', 'PF']],
    ['Mikal Bridges', ['SF', 'SG', 'PF']],
    ['Udonis Haslem', ['PF', 'C']],
    ['Al Horford', ['C', 'PF']],
    ['Devin Booker', ['SG', 'PG']],
    ['Jaylen Brown', ['SG', 'SF', 'PF']],
    ['Anthony Edwards', ['SG', 'SF']],
    ['Ja Morant', ['PG', 'SG']],
  ];

  for (const [name, expected] of checks) {
    const cards = BASE_PLAYERS.filter((p) => p.name === name);
    assert.ok(cards.length > 0, `Expected cards for ${name}`);
    for (const card of cards) {
      for (const pos of expected) {
        assert.ok(
          canPlayPosition(card, pos),
          `Expected ${card.id} (${name}, ${card.pos}) to play ${pos}, got ${formatPlayerPositions(card)}`
        );
      }
    }
  }

  // Mike Dunleavy Sr. (1985 Bucks) vs Mike Dunleavy Jr. (2015 Bulls)
  const dunleavySr = BASE_PLAYERS.find((p) => p.id === 'scr_dunleavy_mil_1985')!;
  const dunleavyJr = BASE_PLAYERS.find((p) => p.id === 'k15_dunleavy_chi')!;
  assert.equal(formatPlayerPositions(dunleavySr), 'PG / SG');
  assert.equal(formatPlayerPositions(dunleavyJr), 'SF / SG');

  // Every card has unique positions without repeating card.pos inside secondaryPositions
  for (const card of BASE_PLAYERS) {
    const positions = getPlayerPositions(card);
    assert.equal(new Set(positions).size, positions.length, `Duplicate position on ${card.id}`);
    assert.equal(
      (card.secondaryPositions ?? []).includes(card.pos),
      false,
      `Primary pos duplicated inside secondaryPositions on ${card.id}`
    );
  }
});

test('NBA 2K27 players match authentic combo positions across all added squads', () => {
  const checks2k27: Array<[string, string, Array<'PG' | 'SG' | 'SF' | 'PF' | 'C'>]> = [
    ['k27_flagg_dal', 'Cooper Flagg', ['SF', 'PG']],
    ['k27_giddey_chi', 'Josh Giddey', ['PG', 'SF']],
    ['k27_vassell_sas', 'Devin Vassell', ['SF', 'PF', 'SG']],
    ['k27_cwilson_chi', 'Caleb Wilson', ['PF', 'SF']],
    ['k27_jjohnson_atl', 'Jalen Johnson', ['PF', 'SF']],
    ['k27_harper_sas', 'Dylan Harper', ['PG', 'SG']],
    ['k27_peterson_uta', 'Darryn Peterson', ['SG', 'PG']],
  ];

  for (const [id, name, expected] of checks2k27) {
    const card = BASE_PLAYERS.find((p) => p.id === id);
    assert.ok(card, `Expected 2K27 player ${id} (${name})`);
    for (const pos of expected) {
      assert.ok(
        canPlayPosition(card, pos),
        `Expected ${id} (${name}) to play ${pos}, got ${formatPlayerPositions(card)}`
      );
    }
  }
});

test('1958 St. Louis Hawks strict vs combo positions and classic additions match instructions', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  assert.equal(formatPlayerPositions(byId['stl_pettit_1958']), 'PF / C');
  assert.equal(formatPlayerPositions(byId['stl_hagan_1958']), 'SF');
  assert.equal(formatPlayerPositions(byId['stl_macauley_1958']), 'C');
  assert.equal(formatPlayerPositions(byId['stl_martin_1958']), 'PG / SG');
  assert.equal(formatPlayerPositions(byId['stl_mcmahon_1958']), 'SG');

  assert.equal(formatPlayerPositions(byId['scr_wilt_lal_1971']), 'C / PF');
  assert.equal(formatPlayerPositions(byId['scr_malone_lal_2004']), 'PF / C');
  assert.equal(formatPlayerPositions(byId['k27_avdija_por']), 'SF / SG·PF');
  assert.equal(formatPlayerPositions(byId['k27_dmitchell_mia']), 'PG');
  assert.equal(formatPlayerPositions(byId['k27_clingan_por']), 'C');

  // Turn-10 additions: strict vs combo positions
  assert.equal(formatPlayerPositions(byId['scr_pjbrown_mia_1997']), 'C');
  assert.equal(formatPlayerPositions(byId['scr_mourning_mia_1997']), 'C / PF');
  assert.equal(formatPlayerPositions(byId['scr_cousy_bos_1957']), 'PG');
  assert.equal(formatPlayerPositions(byId['scr_sharman_bos_1957']), 'SG');
  assert.equal(formatPlayerPositions(byId['scr_loscutoff_bos_1957']), 'SF');
  assert.equal(formatPlayerPositions(byId['scr_russell_bos_1957']), 'C');
  assert.equal(formatPlayerPositions(byId['scr_mikan_mnl_1950']), 'C');
  assert.equal(formatPlayerPositions(byId['scr_crobinson_phi_1989']), 'SF / PF');
  assert.equal(formatPlayerPositions(byId['scr_frazier_nyk_1972']), 'PG / SG');
  assert.equal(formatPlayerPositions(byId['scr_debusschere_nyk_1972']), 'PF / SF');

  // Newly added 1976-77 Blazers, 1985-86 Bulls & 2K27 squads
  assert.equal(formatPlayerPositions(byId['scr_walton_por_1977']), 'C');
  assert.equal(formatPlayerPositions(byId['scr_twardzik_por_1977']), 'PG');
  assert.equal(formatPlayerPositions(byId['scr_gervin_chi_1986']), 'SF / SG');
  assert.equal(formatPlayerPositions(byId['scr_oakley_chi_1986']), 'PF / C');
  assert.equal(formatPlayerPositions(byId['scr_dailey_chi_1986']), 'PG / SG');
  assert.equal(formatPlayerPositions(byId['k27_trae_was']), 'PG');
  assert.equal(formatPlayerPositions(byId['k27_dybantsa_was']), 'SF / PF');
  assert.equal(formatPlayerPositions(byId['k27_sarr_was']), 'C / PF');
  assert.equal(formatPlayerPositions(byId['k27_larsson_mia']), 'SF / PG');
  assert.equal(formatPlayerPositions(byId['k27_murrayboyles_tor']), 'C / PF');
  assert.equal(formatPlayerPositions(byId['k27_duren_det']), 'C');
  assert.equal(formatPlayerPositions(byId['k27_lendeborg_gsw']), 'SF / PF');
});


test("'80 Lakers: rookie Magic plays all five positions, and only Magic cards ever do", () => {
  const magic80 = BASE_PLAYERS.find((p) => p.id === 'scr_magic_lal_1980');
  assert.ok(magic80);
  assert.deepEqual([...getPlayerPositions(magic80!)].sort(), ['C', 'PF', 'PG', 'SF', 'SG']);
  const allFive = BASE_PLAYERS.filter((p) => getPlayerPositions(p).length === 5);
  assert.ok(allFive.length >= 1);
  for (const p of allFive) assert.equal(p.name, 'Magic Johnson', `${p.id} should not play all five positions`);
});

test("requested squads exist: '80 LAL, '83 BOS, '84 BOS, '08 HOU, and the 2K17 Jazz ratings", () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  const count = (suffix: string) => BASE_PLAYERS.filter((p) => p.id.endsWith(suffix)).length;
  assert.equal(count('_lal_1980'), 7);
  assert.equal(count('_bos_1983'), 8);
  assert.equal(count('_bos_1984'), 9);
  assert.equal(count('_hou_2008'), 9);
  assert.equal(byId['k17_hayward_uta']?.ovr, 88);
  assert.equal(byId['k17_gobert_uta']?.ovr, 84);
  assert.ok(byId['k17_ingles_uta'] && byId['k17_exum_uta']);
});

test('every NBA franchise has a 2K27 roster, with no player on two 2K27 teams', () => {
  const k27 = BASE_PLAYERS.filter((p) => p.editionLabel === '2K27');
  const teams = new Set(k27.map((p) => p.teamAbbr));
  assert.equal(teams.size, 30);
  for (const t of ['BKN', 'IND', 'LAC', 'MEM', 'MIL', 'NOP', 'OKC', 'ORL', 'PHX']) {
    assert.ok(k27.filter((p) => p.teamAbbr === t).length >= 8, `${t} 2K27 roster`);
  }
  const names = k27.map((p) => p.name);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
  const byName = Object.fromEntries(k27.map((p) => [p.name, p]));
  assert.equal(byName['Kawhi Leonard']?.teamAbbr, 'TOR');
  assert.equal(byName['Brandon Ingram']?.teamAbbr, 'LAC');
  assert.equal(byName['Shai Gilgeous-Alexander']?.ovr, 97);
});

test("'92 Celtics and '86 Sixers squads exist", () => {
  assert.equal(BASE_PLAYERS.filter((p) => p.id.endsWith('_bos_1992')).length, 9);
  assert.equal(BASE_PLAYERS.filter((p) => p.id.endsWith('_phi_1986')).length, 8);
});

test('ten fan-favourite classic squads exist with 8 players each', () => {
  for (const key of ['hou_1986', 'nyk_1994', 'nyk_1970', 'lal_2010', 'gsw_1991', 'gsw_1975', 'hou_1995', 'mil_2001', 'lal_1998', 'sea_1979']) {
    assert.equal(BASE_PLAYERS.filter((p) => p.id.endsWith(`_${key}`)).length, 8, key);
  }
});

test('requested tweaks: Sampson PF/C, Barry and Mullin shoot from deep', () => {
  const card = (id: string) => BASE_PLAYERS.find((p) => p.id === id)!;
  assert.deepEqual([...getPlayerPositions(card('scr_sampson_hou_1986'))].sort(), ['C', 'PF']);
  assert.equal(card('scr_barry_gsw_1975').threePtTendency, 70);
  assert.equal(card('scr_mullin_gsw_1991').threePtTendency, 60);
  for (const p of BASE_PLAYERS.filter((x) => x.name === 'Chris Mullin')) assert.equal(p.threePtTendency, 60);
});

test('losing teams with stars: 10 squads with the agreed ratings', () => {
  const card = (id: string) => BASE_PLAYERS.find((p) => p.id === id);
  for (const [suffix, n] of [['_sfw_1963', 8], ['_lal_1976', 8], ['_noj_1977', 8], ['_uta_1982', 8], ['_phi_1992', 8], ['_lal_2005', 8], ['_bos_2007', 9], ['_min_2007', 8], ['_lal', 0], ['_nop', 0]] as const) {
    if (n) assert.equal(BASE_PLAYERS.filter((p) => p.id.endsWith(suffix)).length, n, suffix);
  }
  assert.equal(BASE_PLAYERS.filter((p) => p.id.startsWith('k22_') && p.teamAbbr === 'LAL').length, 8);
  assert.equal(BASE_PLAYERS.filter((p) => p.id.startsWith('k17_') && p.teamAbbr === 'NOP').length, 8);
  const want: Record<string, number> = {
    scr_barkley_phi_1992: 94, scr_maravich_noj_1977: 94, scr_kareem_lal_1976: 97, scr_dantley_uta_1982: 92,
    scr_rgreen_uta_1982: 84, scr_gilliam_phi_1992: 84, scr_randerson_phi_1992: 78, scr_odom_lal_2005: 85,
    scr_ajefferson_bos_2007: 83, scr_wilt_sfw_1963: 97, k22_lebron_lal: 96, k17_ad_nop: 94, k17_cousins_nop: 91,
  };
  for (const [id, ovr] of Object.entries(want)) assert.equal(card(id)?.ovr, ovr, id);
});

test('1966 STL, 1969 ATL, 1970 LAL, 2002 WAS and 1978 NOJ squads with requested ratings', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  for (const [suffix, n] of [['_stl_1966', 10], ['_atl_1969', 9], ['_lal_1970', 9], ['_was_2002', 10], ['_noj_1978', 9]] as const) {
    assert.equal(BASE_PLAYERS.filter((p) => p.id.startsWith('scr_') && p.id.endsWith(suffix)).length, n, suffix);
  }
  const ovr: Record<string, number> = {
    scr_beaty_atl_1969: 92, scr_beaty_stl_1966: 89, scr_west_lal_1970: 97, scr_wilt_lal_1970: 94,
    scr_baylor_lal_1970: 89, scr_jordan_was_2002: 90, scr_maravich_noj_1978: 92, scr_truck_noj_1978: 91,
  };
  for (const [id, v] of Object.entries(ovr)) assert.equal(byId[id]?.ovr, v, id);
  assert.ok(byId['scr_truck_noj_1978'].rebounding >= 99, 'Truck Robinson: elite rebounder');
  assert.deepEqual(formatPlayerPositions(byId['scr_truck_noj_1978']).split('/').map((s) => s.trim()).sort(), ['C', 'PF']);
});

test('rookie LeBron, Carmelo and Bird squads plus all 30 NBA 2K16 teams', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  for (const [suffix, n] of [['_cle_2004', 10], ['_den_2004', 10], ['_bos_1980', 10]] as const) {
    assert.equal(BASE_PLAYERS.filter((p) => p.id.startsWith('scr_') && p.id.endsWith(suffix)).length, n, suffix);
  }
  assert.equal(byId['scr_lebron_cle_2004']?.ovr, 89);
  assert.equal(byId['scr_carmelo_den_2004']?.ovr, 87);
  assert.equal(byId['scr_bird_bos_1980']?.ovr, 92);
  const k16Teams = new Set(BASE_PLAYERS.filter((p) => p.editionLabel === '2K16').map((p) => p.teamAbbr));
  assert.equal(k16Teams.size, 30, [...k16Teams].sort().join(' '));
  assert.equal(byId['lebron_2k16']?.ovr, 98);
  // 2K16 launch ratings for the added teams
  assert.equal(BASE_PLAYERS.find((p) => p.editionLabel === '2K16' && p.name === 'James Harden')?.ovr, 94);
  assert.equal(BASE_PLAYERS.find((p) => p.editionLabel === '2K16' && p.name === 'Kobe Bryant')?.ovr, 85);
  assert.equal(BASE_PLAYERS.find((p) => p.editionLabel === '2K16' && p.name === 'Kevin Durant')?.ovr, 96);
});

test('2K16 stars raised; the 73-9 Warriors are the best 2K16 team', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  const want: Record<string, number> = {
    curry_2k16: 98, lebron_2k16: 98, k16_durant_okc: 96, k16_westbrook_okc: 91, kyrie_2k16: 93,
    klay_2k16: 91, draymond_2k16: 90, iguodala_2k16: 85,
  };
  for (const [id, ovr] of Object.entries(want)) assert.equal(byId[id]?.ovr, ovr, id);
  const teams = new Map<string, number[]>();
  for (const p of BASE_PLAYERS.filter((x) => x.editionLabel === '2K16')) {
    teams.set(p.teamAbbr, [...(teams.get(p.teamAbbr) ?? []), p.ovr]);
  }
  const top8 = (a: number[]) => a.sort((x, y) => y - x).slice(0, 8).reduce((s, v) => s + v, 0) / 8;
  const ranked = [...teams.entries()].map(([t, o]) => [t, top8(o)] as const).sort((a, b) => b[1] - a[1]);
  assert.equal(ranked[0][0], 'GSW', ranked.slice(0, 4).map(([t, v]) => `${t} ${v.toFixed(1)}`).join(', '));
  assert.ok(teams.get('GSW')!.length >= 10, 'full Warriors rotation');
  assert.ok(teams.get('CLE')!.length >= 10, 'full Cavaliers rotation');
  for (const [t, o] of teams) assert.ok(o.length >= 10, `2K16 ${t} has ${o.length} cards`);
  assert.equal(byId['k16_kaminsky_cha']?.ovr, 73);
});
