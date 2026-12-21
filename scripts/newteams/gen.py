"""Add the Dec 21 team-seasons to every data file. Run from the repo root: python3 scripts/newteams/gen.py"""
import json, os, re, subprocess, sys, unicodedata
sys.path.insert(0, os.path.dirname(__file__))
from teams_dec21 import TEAMS, CARDS, POSITIONS, PORTRAITS, SILHOUETTE_IDS

ROOT = os.getcwd()
ATTR = '/home/claude/attr/'
ORDER = ['finishing','postControl','midRange','threePoint','freeThrow','ballHandle','passAccuracy','vision',
         'perimeterD','interiorD','steal','block','offReb','defReb','speed','strength','vertical','stamina']

def slugify(name):
    s = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[.'’]", '', s)
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

# ---- stats from the team pages
stats, record = {}, {}
key = None
for line in open(os.path.join(os.path.dirname(__file__), 'stats_dec21.txt'), encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#'):
        continue
    if line.startswith('='):
        _, t, y, w, l = line.split()
        key = t + y; record[key] = (int(w), int(l)); continue
    f = line.split('|')
    stats[(key, f[0])] = f

def num(x):
    return float(x) if x not in ('', None) else None

def pct(x):
    return None if x in ('', None) else round(float(x) * 100, 1)

def tendency(tpa):
    pts = [(0, 0), (0.1, 5), (0.5, 14), (1.5, 32), (2.5, 43), (3.5, 49), (4.5, 55), (5.5, 61), (6.5, 69), (7.5, 72), (8.5, 76), (9.5, 86)]
    if tpa is None: return 0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if tpa <= x1: return round(y0 + (y1 - y0) * (tpa - x0) / (x1 - x0))
    return 86

# ---- heights: roster heights for new players; existing players keep theirs
ROSTER_HW = {
 'parkean01': (78, 215), 'hicksjj01': (81, 242), 'armstbj01': (74, 175), 'kerrst01': (75, 175), 'harpero01': (78, 185),
 'longllu01': (86, 265), 'perduwi01': (84, 240), 'wrighdo01': (81, 205), 'biedran01': (83, 240), 'willire02': (78, 205),
 'udohek01': (82, 245), 'radmavl01': (82, 227), 'blakest01': (75, 172), 'clarkea01': (82, 225), 'howarju01': (81, 240),
 'giricgo01': (78, 210), 'stevede01': (77, 210), 'boganke01': (77, 215), 'stricro02': (75, 175), 'brandte01': (71, 180),
 'phillbo01': (77, 210), 'millsch01': (78, 215), 'ferryda01': (82, 230), 'cagemi01': (81, 224), 'surabo01': (77, 200),
}

attr_rows_src = open('src/data/attributeRows.ts', encoding='utf-8').read()
rows_existing = dict(re.findall(r'"([^"]+)": \'([^\']+)\'', attr_rows_src))
cards_json = json.load(open(ATTR + 'cards.json'))
name_hw = {}
for c in cards_json:
    r = rows_existing.get(c['id'])
    if r:
        _, h, w, _ = r.split('|')
        name_hw.setdefault(c['name'], (int(h), int(w)))

positions_src = open('src/data/positions.ts', encoding='utf-8').read()
eligible = dict((n, re.findall(r"'([A-Z]{1,2})'", v)) for n, v in re.findall(r"^\s*'([^']+)': \[([^\]]*)\]", positions_src, re.M))
eligible.update({n: p for n, p in POSITIONS.items()})

new_cards = []
for t, y, ed, hist in TEAMS:
    k = t + str(y)
    w, l = record[k]
    for (cid, name, pos, bref, nba, jersey, ovr, ins, sht, ply, dfn, reb) in CARDS[k]:
        f = stats[(k, bref)]
        _, _, age, g, mpg, pts, trb, ast, stl, blk, ft, p3, tpa, ts = f
        tpa_v = num(tpa)
        s = {'gp': int(g), 'ppg': num(pts), 'rpg': num(trb), 'apg': num(ast), 'spg': num(stl), 'bpg': num(blk),
             'tsPct': pct(ts), 'threePct': (None if p3 == '' or (tpa_v == 0 and p3 in ('.000', '')) else pct(p3)),
             'threePa': tpa_v, 'age': int(age), 'teamW': w, 'teamL': l}
        sec = [p for p in eligible.get(name, [pos]) if p != pos]
        new_cards.append({'id': cid, 'name': name, 'slug': slugify(name), 'year': y, 'ed': ed, 'hist': hist, 'team': t, 'pos': pos,
                          'sec': sec, 'ovr': ovr, 'inside': ins, 'shooting': sht, 'playmaking': ply, 'defense': dfn, 'rebounding': reb,
                          'tpt': tendency(tpa_v), 'ft': round(float(ft) * 100), 'stats': s,
                          '_nba': nba, '_jersey': jersey, '_bref': bref})

ids = {c['id'] for c in cards_json}
dupes = [c['id'] for c in new_cards if c['id'] in ids]
assert not dupes, dupes
print('new cards', len(new_cards))

# ---- 1. card files
FILE_FOR = {('CHI', 1995): 'classic1990s', ('CLE', 1996): 'classic1990s', ('ORL', 2004): 'classic2000s',
            ('CLE', 2010): 'classic2010s', ('GSW', 2011): 'classic2010s', ('LAL', 2012): 'nba2k12', ('LAL', 2013): 'nba2k13'}
blocks = {}
for t, y, ed, hist in TEAMS:
    out = [f'  // {t} {y-1}-{str(y)[2:]}']
    for c in [c for c in new_cards if c['team'] == t and c['year'] == y]:
        note = ''
        if not hist and c['name'] in ('Kobe Bryant', 'Pau Gasol', 'Andrew Bynum', 'Dwight Howard', 'Steve Nash', 'Antawn Jamison'):
            note = f'    // {ed} launch rating\n'
        out.append('  {\n' + f'    id: {json.dumps(c["id"])},\n    name: {json.dumps(c["name"])},\n    pos: "{c["pos"]}",\n    year: {y},\n'
                   f'    editionLabel: {json.dumps(ed)},\n    isHistoric: {"true" if hist else "false"},\n    teamAbbr: "{t}",\n{note}'
                   f'    ovr: {c["ovr"]},\n    inside: {c["inside"]},\n    shooting: {c["shooting"]},\n    playmaking: {c["playmaking"]},\n'
                   f'    defense: {c["defense"]},\n    rebounding: {c["rebounding"]},\n    threePtTendency: {c["tpt"]},\n    ftPct: {c["ft"]},\n'
                   f'    nbaId: "{c["_nba"]}",\n    jersey: "{c["_jersey"]}",\n  }},')
    blocks.setdefault(FILE_FOR[(t, y)], []).append('\n'.join(out))
for fname, bl in blocks.items():
    p = f'src/data/cards/{fname}.ts'
    s = open(p, encoding='utf-8').read()
    i = s.rstrip().rindex('];')
    s = s[:i].rstrip() + '\n' + '\n'.join(bl) + '\n];\n'
    n = len(re.findall(r'^\s+id: ', s, re.M))
    s = re.sub(r'(: )\d+( cards\.)', lambda m: f'{m.group(1)}{n}{m.group(2)}', s, count=1)
    open(p, 'w', encoding='utf-8').write(s)
    print(fname, n, 'cards')

# ---- 2. season stats
def fmt(v):
    if v is None: return 'null'
    return str(int(v)) if float(v).is_integer() and not isinstance(v, float) else (str(v).rstrip('0').rstrip('.') if isinstance(v, float) else str(v))
p = 'src/data/seasonStats.ts'
s = open(p, encoding='utf-8').read()
i = s.index('const ROWS: Record<string, Row> = {')
j = s.index('\n};', i)
add = ''.join(f'\n  {json.dumps(c["id"])}: [' + ','.join(fmt(c['stats'][k]) for k in ('gp','ppg','rpg','apg','spg','bpg','tsPct','threePct','threePa','age','teamW','teamL')) + '],' for c in new_cards)
s = s[:j] + add + s[j:]
open(p, 'w', encoding='utf-8').write(s)

# ---- 3. positions
p = 'src/data/positions.ts'
s = open(p, encoding='utf-8').read()
i = s.index('export const ELIGIBLE_POSITIONS_BY_NAME')
j = s.index('\n};', i)
add = '\n\n  // Added with the Dec 21, 2026 team-seasons\n' + '\n'.join(f"  '{n}': [{', '.join(repr(x) for x in v)}]," for n, v in POSITIONS.items() if f"'{n}':" not in s[i:j])
s = s[:j] + add + s[j:]
open(p, 'w', encoding='utf-8').write(s)

# ---- 4. headshots
p = 'src/data/classicHeadshots.ts'
s = open(p, encoding='utf-8').read()
m = re.search(r'CDN_SILHOUETTE_NBA_IDS: ReadonlySet<string> = new Set\(\[([^\]]*)\]\)', s)
have = re.findall(r'"(\d+)"', m.group(1))
allids = sorted(set(have) | set(SILHOUETTE_IDS), key=int)
s = s[:m.start(1)] + ','.join(f'"{x}"' for x in allids) + s[m.end(1):]
i = s.index('export const CLASSIC_HEADSHOT_URLS_BY_NAME')
j = s.index('\n};', i)
add = ''.join(f'\n  {json.dumps(n)}: {json.dumps(u)},' for n, u in PORTRAITS.items() if json.dumps(n) + ':' not in s[i:j])
s = s[:j] + add + s[j:]
open(p, 'w', encoding='utf-8').write(s)

# ---- 5. attributes via the existing build (new cards appended to its card list)
work = '/home/claude/attr_new/'
os.makedirs(work, exist_ok=True)
for f in os.listdir(ATTR):
    if f.endswith('.txt'):
        open(work + f, 'w').write(open(ATTR + f).read())
clean_new = [{k: v for k, v in c.items() if not k.startswith('_')} for c in new_cards]
json.dump(cards_json + clean_new, open(work + 'cards.json', 'w'))
subprocess.run([sys.executable, 'scripts/attributes/build.py'], check=True, env={**os.environ, 'ATTR_DIR': work})
attrs = json.load(open(work + 'attributes.json'))
p = 'src/data/attributeRows.ts'
s = open(p, encoding='utf-8').read()
j = s.rindex('\n};')
add = ''
for c in new_cards:
    a = attrs[c['id']]
    h, w = name_hw.get(c['name']) or ROSTER_HW.get(c['_bref']) or (a['h'], a['w'])
    digits = ''.join(f"{max(25, min(99, a['a'][k])):02d}" for k in ORDER)
    add += f"\n  {json.dumps(c['id'])}: '{digits}|{h}|{w}|{'k' if a['src'].startswith('2K27') else 's'}',"
s = s[:j] + add + s[j:]
open(p, 'w', encoding='utf-8').write(s)

# ---- 6. card list for the Briefcase build (and future attribute builds)
json.dump(cards_json + clean_new, open(ATTR + 'cards.json', 'w'))
json.dump({c['slug']: c['_bref'] for c in new_cards}, open(os.path.join(os.path.dirname(__file__), 'bref_match_dec21.json'), 'w'), indent=0)
print('done')
