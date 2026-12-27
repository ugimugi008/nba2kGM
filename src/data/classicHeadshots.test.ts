import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { BASE_PLAYERS } from './players';
import { normalizePlayerName } from '../engine/spinDraft';
import {
  CDN_NON_PLAYER_NBA_IDS,
  CDN_SILHOUETTE_NBA_IDS,
  CDN_UNVERIFIED_CLASSIC_NBA_IDS,
  CLASSIC_HEADSHOT_URLS_BY_NAME,
  CUSTOM_HEADSHOT_URLS,
  getClassicHeadshotFocus,
  getClassicHeadshotUrl,
  headshotFocusStyle,
  resolvePlayerHeadshotUrl,
} from './classicHeadshots';

test('classic headshot registry serves Wikimedia portraits when NBA CDN returns blank silhouette', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));

  // Players whose nbaId returns 4937-byte silhouette on cdn.nba.com must resolve to Wikimedia URLs
  for (const [id, name] of [
    ['scr_mcginnis_phi_1977', 'George McGinnis'],
    ['scr_hbibby_phi_1977', 'Henry Bibby'],
    ['scr_wbfree_phi_1977', 'World B. Free'],
    ['scr_loscutoff_bos_1957', 'Jim Loscutoff'],
    ['scr_heinsohn_bos_1957', 'Tom Heinsohn'],
    ['scr_pollard_mnl_1950', 'Jim Pollard'],
    ['scr_mikkelsen_mnl_1950', 'Vern Mikkelsen'],
    ['scr_carlson_mnl_1950', 'Don Carlson'],
    ['scr_ferrin_mnl_1950', 'Arnie Ferrin'],
    ['scr_lever_den_1985', 'Fat Lever'],
    ['scr_bradley_nyk_1972', 'Bill Bradley'],
    ['stl_hagan_1958', 'Cliff Hagan'],
    ['stl_martin_1958', 'Slater Martin'],
    ['scr_larusso_lal_1965', 'Rudy LaRusso'],
    ['scr_barnett_lal_1965', 'Dick Barnett'],
    ['scr_imhoff_lal_1965', 'Darrall Imhoff'],
    ['scr_mlucas_por_1977', 'Maurice Lucas'],
    ['scr_lhollins_por_1977', 'Lionel Hollins'],
    ['scr_bgross_por_1977', 'Bob Gross'],
    ['scr_twardzik_por_1977', 'Dave Twardzik'],
  ]) {
    const card = byId[id];
    assert.ok(card, `Expected player card ${id}`);
    assert.equal(card.name, name);
    assert.ok(CDN_SILHOUETTE_NBA_IDS.has(card.nbaId) || CDN_UNVERIFIED_CLASSIC_NBA_IDS.has(card.nbaId), `${id} (${card.nbaId}) should be blank or not-yet-checked on the CDN`);
    const resolved = resolvePlayerHeadshotUrl(card, true);
    assert.ok(resolved?.startsWith('https://'), `Expected classic Wikimedia URL for ${name}`);
    assert.equal(resolved, getClassicHeadshotUrl(name));
  }

  // Historic legends with real portraits hosted on cdn.nba.com keep CDN URL when CDN is available
  for (const [id, expectedNbaId] of [
    ['scr_russell_bos_1957', '78049'],
    ['scr_mikan_mnl_1950', '600012'],
    ['scr_erving_phi_1977', '76681'],
    ['scr_frazier_nyk_1972', '76750'],
    ['scr_reed_nyk_1972', '77929'],
    ['scr_lucas_nyk_1972', '77418'], // real retro photo once his ID was corrected
    ['scr_mourning_mia_1997', '297'],
    ['scr_pjbrown_mia_1997', '136'],
    ['scr_walton_por_1977', '78450'],
    ['scr_oakley_chi_1986', '891'],
    ['scr_maravich_noj_1977', '77459'],
    ['scr_sharman_bos_1957', '78126'],
    ['stl_macauley_1958', '77429'],
    ['scr_debusschere_nyk_1972', '76545'],
    ['scr_monroe_nyk_1972', '600006'],
  ]) {
    const card = byId[id];
    assert.ok(card, `Expected player card ${id}`);
    assert.equal(card.nbaId, expectedNbaId);
    assert.equal(CDN_SILHOUETTE_NBA_IDS.has(card.nbaId), false);
    assert.equal(
      resolvePlayerHeadshotUrl(card, true),
      `https://cdn.nba.com/headshots/nba/latest/260x190/${expectedNbaId}.png`
    );
  }

  // All Wikimedia fallback URLs must be HTTPS Wikimedia endpoints
  for (const [name, url] of Object.entries(CLASSIC_HEADSHOT_URLS_BY_NAME)) {
    assert.ok(
      url.startsWith('https://thumb.wikimedia.org/') || url.startsWith('https://upload.wikimedia.org/'),
      `Invalid classic headshot domain for ${name}: ${url}`
    );
  }
});

test('all cards have a portrait and post-career NBA images are excluded', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  for (const card of BASE_PLAYERS) {
    assert.ok(resolvePlayerHeadshotUrl(card, true), `Missing headshot for ${card.id} (${card.name})`);
  }
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_drexler_por_1991'], true), '/headshots/clyde-drexler.jpg');
  assert.equal(resolvePlayerHeadshotUrl({ name: 'Unknown', nbaId: '' }, true), null);

  // Father and son share the same display name.
  const bucks = BASE_PLAYERS.find((p) => p.nbaId === '76616')!;
  assert.equal(resolvePlayerHeadshotUrl(bucks, true), '/headshots/mike-dunleavy.jpg');
  assert.ok(resolvePlayerHeadshotUrl(byId['k15_dunleavy_chi'], true)?.endsWith('/2399.png'));

  // Players whose NBA CDN headshot is a coach/staff/recent photo never use the CDN image.
  const nonPlayerCards = BASE_PLAYERS.filter((p) => CDN_NON_PLAYER_NBA_IDS.has(p.nbaId));
  assert.ok(nonPlayerCards.length >= 13);
  for (const card of nonPlayerCards) {
    const url = resolvePlayerHeadshotUrl(card, true);
    assert.ok(url === null || !url.includes('cdn.nba.com'), `${card.name} must not use the post-career CDN headshot`);
  }
  assert.ok(resolvePlayerHeadshotUrl(nonPlayerCards.find((p) => p.name === 'Steve Nash')!, true)?.includes('wikimedia'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_gervin_chi_1986'], true)?.includes('George_Gervin_ABA'));
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_sgreen_chi_1986'], true), '/headshots/sidney-green.jpg');
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_dailey_chi_1986'], true), '/headshots/quintin-dailey.jpg');

  // Corrected NBA IDs (they previously pointed at Chris Webber / Hersey Hawkins / Michael Cooper).
  assert.equal(byId['ksmith_94']?.nbaId, '181');
  assert.equal(byId['scr_augmon_por_2000']?.nbaId, '278');
  assert.equal(BASE_PLAYERS.find((p) => p.name === 'Wayne Cooper')?.nbaId, '76441');
  const sharedIds = new Map<string, Set<string>>();
  for (const p of BASE_PLAYERS) {
    if (!p.nbaId) continue;
    const names = sharedIds.get(p.nbaId) ?? new Set<string>();
    names.add(p.name);
    sharedIds.set(p.nbaId, names);
  }
  // Same person under a later name is allowed (the draft treats both names as one player).
  const sameNameKey = (n: string) => normalizePlayerName(n);
  const dupes = [...sharedIds.entries()]
    .filter(([, n]) => new Set([...n].map(sameNameKey)).size > 1)
    .map(([id, n]) => `${id}: ${[...n].join(' / ')}`);
  assert.deepEqual(dupes, [], 'Each NBA ID should belong to one player');
});

test('classic IDs that are blank on cdn.nba.com never use it', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_nixon_lal_1980'], true), '/headshots/norm-nixon.jpg');
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_maxwell_bos_1983'], true)?.includes('Cedric_Maxwell_UNCC'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_wedman_bos_1984'], true)?.includes('Scott_Wedman'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_wilkes_lal_1980'], true)?.includes('wikimedia'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_archibald_bos_1983'], true)?.includes('cdn.nba.com')); // real retro photo on NBA.com
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_ghenderson_bos_1984'], true)?.includes('Gerald_Henderson_Celtics'));
});

test('corrected NBA IDs: Ceballos, Hot Rod Williams and Jerry Lucas no longer borrow other players', () => {
  const id = (n: string) => BASE_PLAYERS.find((p) => p.name === n)?.nbaId;
  assert.equal(id('Cedric Ceballos'), '76');
  assert.equal(id('Hot Rod Williams'), '73');
  assert.equal(id('Jerry Lucas'), '77418');
  assert.equal(id('Nick Van Exel'), '89');
  assert.equal(id('Hubert Davis'), '93');
  assert.equal(id('John Lucas'), '77419');
});

test('NBA IDs match NBA.com: former mix-ups no longer show someone else', () => {
  const id = (n: string) => BASE_PLAYERS.find((p) => p.name === n)?.nbaId;
  assert.equal(id('Bob Cousy'), '600003');      // was 76462 = Dave Cowens
  assert.equal(id('Bob Dandridge'), '76500');   // was 76504 = Adrian Dantley
  assert.equal(id('Adrian Dantley'), '76504');
  assert.equal(id('Hersey Hawkins'), '765');    // was 248 = George Lynch
  assert.equal(id('Rick Mahorn'), '328');       // was 324 = Anthony Peeler
  assert.equal(id('Gail Goodrich'), '76832');
  assert.equal(id('James Worthy'), '1460');
  // Checked on cdn.nba.com: Cousy and Hawkins have real photos, Mahorn and Dandridge are blank.
  for (const n of ['Bob Cousy', 'Hersey Hawkins']) {
    const card = BASE_PLAYERS.find((p) => p.name === n)!;
    assert.ok(resolvePlayerHeadshotUrl(card, true)?.includes('cdn.nba.com'), `${n} should use the NBA photo`);
  }
  for (const n of ['Rick Mahorn', 'Bob Dandridge']) {
    const card = BASE_PLAYERS.find((p) => p.name === n)!;
    assert.ok(CDN_SILHOUETTE_NBA_IDS.has(card.nbaId), `${n} is blank on the CDN`);
  }
});

test('every card NBA ID has been checked on cdn.nba.com', () => {
  assert.equal(CDN_UNVERIFIED_CLASSIC_NBA_IDS.size, 0);
  // Placeholder photos (other than the standard silhouette) count as blank too.
  for (const id of ['76497', '77043', '76876', '181', '278', '76441', '76895', '77420', '78387']) {
    assert.ok(CDN_SILHOUETTE_NBA_IDS.has(id), `${id} is a placeholder image`);
  }
  // Former staff-photo flags that now show playing-era photos on NBA.com
  assert.equal(CDN_NON_PLAYER_NBA_IDS.has('757'), false); // Damon Stoudamire, Grizzlies jersey
  assert.equal(CDN_NON_PLAYER_NBA_IDS.has('101123'), false); // Gerald Green, Rockets jersey
});

test('Jack Sikma and Pete Maravich have playing-era photos', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_sikma_sea_1979'], true), '/headshots/jack-sikma.jpg');
  assert.equal(
    resolvePlayerHeadshotUrl(byId['scr_maravich_noj_1977'], true),
    'https://cdn.nba.com/headshots/nba/latest/260x190/77459.png'
  );
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_sampson_hou_1986'], true)?.includes('Ralph_Sampson'));
});

test('focus framing keeps the photo covering the whole avatar', () => {
  for (const [name, f] of Object.entries(
    Object.fromEntries(Object.keys(CLASSIC_HEADSHOT_URLS_BY_NAME).map((n) => [n, getClassicHeadshotFocus(n)]))
  )) {
    if (!f) continue;
    assert.ok(f.zoom >= 1 && f.x >= 0 && f.x <= 100 && f.y >= 0 && f.y <= 100, name);
    const st = headshotFocusStyle(f);
    const pct = (v: string) => parseFloat(v) / 100;
    const [w, h, l, t] = [pct(st.width), pct(st.height), pct(st.left), pct(st.top)];
    assert.ok(w >= 1 && h >= 1, `${name} must fill the box`);
    assert.ok(l <= 0 && l + w >= 1 - 1e-9 && t <= 0 && t + h >= 1 - 1e-9, `${name} must not show empty edges`);
  }
  assert.ok(getClassicHeadshotFocus('Jack Sikma'));
  assert.equal(getClassicHeadshotFocus('Brad Daugherty'), null);
});

test('new classic squads: blank NBA.com photos fall back to playing-era Wikimedia shots', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_truck_noj_1978'], true)?.includes('Truck_Robinson'));
  assert.ok(getClassicHeadshotFocus('Truck Robinson'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_beaty_atl_1969'], true)?.includes('Zelmo_Beaty_1966'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_wilkens_stl_1966'], true)?.includes('Lenny_Wilkens_1968'));
  assert.ok(resolvePlayerHeadshotUrl(byId['scr_lue_was_2002'], true)?.includes('cdn.nba.com')); // real Bucks-era photo
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_kwame_was_2002'], true), '/headshots/kwame-brown.jpg');
});

test('owner-supplied photos: Nash only on his Dallas card; DJ, Hudson, Hardaway, Sikma on every card', () => {
  const byId = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  assert.equal(resolvePlayerHeadshotUrl(byId['nash_03'], true), '/headshots/steve-nash-dal.jpg');
  assert.equal(resolvePlayerHeadshotUrl(byId['div_nash_lal_2015'], true), '/headshots/steve-nash-lal.jpg');
  for (const id of ['nash_06', 'nash_07']) {
    assert.ok(!resolvePlayerHeadshotUrl(byId[id], true)?.includes('steve-nash-dal'), id);
  }
  for (const id of ['djohnson_86', 'scr_djohnson_bos_1984', 'scr_djohnson_sea_1979']) {
    assert.equal(resolvePlayerHeadshotUrl(byId[id], true), '/headshots/dennis-johnson.jpg', id);
  }
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_hudson_atl_1969'], false), '/headshots/lou-hudson.jpg');
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_cummings_mil_1985'], true), '/headshots/terry-cummings.jpg');
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_natt_den_1985'], true), '/headshots/calvin-natt.jpg');
  assert.equal(resolvePlayerHeadshotUrl(byId['kidd_02'], true), '/headshots/jason-kidd-njn.jpg');
  assert.equal(resolvePlayerHeadshotUrl(byId['k13_jkidd_nyk'], true), '/headshots/jason-kidd-nyk.jpg');
  assert.ok(!resolvePlayerHeadshotUrl(byId['kidd_11'], true)?.startsWith('/headshots/'));
  for (const id of ['kawhi_14', 'kawhi_2k17']) {
    assert.equal(resolvePlayerHeadshotUrl(byId[id], true), '/headshots/kawhi-leonard-sas.jpg', id);
  }
  assert.equal(resolvePlayerHeadshotUrl(byId['kawhi_2k21'], true), '/headshots/kawhi-leonard-lac.jpg');
  for (const id of ['kawhi_2k19', 'k27_kawhi_tor']) {
    assert.ok(resolvePlayerHeadshotUrl(byId[id], true)?.includes('cdn.nba.com'), id);
  }
  assert.equal(resolvePlayerHeadshotUrl(byId['scr_english_den_1985'], true), '/headshots/alex-english.jpg');
  for (const id of ['cheeks_83', 'scr_cheeks_phi_1986', 'scr_cheeks_phi_1989']) {
    assert.equal(resolvePlayerHeadshotUrl(byId[id], true), '/headshots/maurice-cheeks.jpg', id);
  }
  for (const id of ['scr_thardaway_mia_1997', 'scr_hardaway_gsw_1991']) {
    assert.equal(resolvePlayerHeadshotUrl(byId[id], true), '/headshots/tim-hardaway.jpg', id);
  }
  for (const url of new Set(Object.values(CUSTOM_HEADSHOT_URLS))) {
    assert.ok(existsSync(new URL(`../../public${url}`, import.meta.url)), `${url} must be in public/`);
  }
});
