#!/usr/bin/env python3
"""
Briefcase hint facts: turns Basketball-Reference player pages (crawled into bref.json) plus a few
reference lists into many short, true hint lines per player.

Input  scripts/briefcase/bref.json   {"match": {slug: brefId}, "data": {brefId: "^-separated record"}}
       scripts/briefcase/dunk.txt, three.txt, champs.txt, olympics_other.txt
       /home/claude/attr/cards.json   (every card: slug, name, year, team, pos, ovr)
Output src/data/briefcaseFacts.ts

Record fields (from the crawler): name, nicknames, position, birth country flag, birthplace,
birth year, high school, college, draft line, Hall of Fame line, bling (;), per-season rows
(year~team~games~awards |), jerseys (Team#num ,), amateur honors, notable awards.

Each fact is  type ~ key ~ text . `key` is what other players can share (the game counts how many
players a key fits to judge how revealing a hint is); `text` is what the case shows.
"""
import json
import re
import sys
from collections import Counter, defaultdict

ROOT = '/home/claude/src'
BC = ROOT + '/scripts/briefcase'

bref = json.load(open(BC + '/bref.json'))
match, data = bref['match'], bref['data']
cards = json.load(open('/home/claude/attr/cards.json'))

FRANCHISE = {
    'ATL': 'Hawks', 'STL': 'Hawks', 'MLH': 'Hawks', 'TRI': 'Blackhawks', 'BOS': 'Celtics', 'BRK': 'Nets', 'NJN': 'Nets',
    'NYN': 'Nets', 'NJA': 'Nets', 'CHA': 'Bobcats', 'CHO': 'Hornets', 'CHH': 'Hornets', 'CHI': 'Bulls', 'CLE': 'Cavaliers',
    'DAL': 'Mavericks', 'DEN': 'Nuggets', 'DNA': 'Nuggets', 'DNR': 'Rockets', 'DET': 'Pistons', 'FTW': 'Pistons',
    'GSW': 'Warriors', 'SFW': 'Warriors', 'PHW': 'Warriors', 'HOU': 'Rockets', 'SDR': 'Rockets', 'IND': 'Pacers',
    'INA': 'Pacers', 'LAC': 'Clippers', 'SDC': 'Clippers', 'BUF': 'Braves', 'LAL': 'Lakers', 'MNL': 'Lakers',
    'MEM': 'Grizzlies', 'VAN': 'Grizzlies', 'MIA': 'Heat', 'MIL': 'Bucks', 'MIN': 'Timberwolves', 'NOP': 'Pelicans',
    'NOH': 'Hornets', 'NOK': 'Hornets', 'NYK': 'Knicks', 'OKC': 'Thunder', 'SEA': 'SuperSonics', 'ORL': 'Magic',
    'PHI': '76ers', 'SYR': 'Nationals', 'PHO': 'Suns', 'POR': 'Trail Blazers', 'SAC': 'Kings', 'KCK': 'Kings',
    'KCO': 'Kings', 'CIN': 'Royals', 'ROC': 'Royals', 'SAS': 'Spurs', 'SAA': 'Spurs', 'DLC': 'Chaparrals',
    'TOR': 'Raptors', 'UTA': 'Jazz', 'NOJ': 'Jazz', 'WAS': 'Wizards', 'WSB': 'Bullets', 'CAP': 'Bullets',
    'BAL': 'Bullets', 'CHZ': 'Zephyrs', 'CHP': 'Packers', 'VIR': 'Squires', 'KEN': 'Colonels', 'UTS': 'Stars',
    'SSL': 'Spirits', 'MMS': 'Sounds', 'PTP': 'Pipers', 'OAK': 'Oaks', 'ANA': 'Amigos', 'LAS': 'Stars',
    'BLB': 'Bullets', 'AND': 'Packers', 'WAT': 'Hawks', 'SHE': 'Red Skins', 'INO': 'Olympians', 'DNN': 'Nuggets',
}
COUNTRY = {
    'us': 'the U.S.', 'ca': 'Canada', 'fr': 'France', 'de': 'Germany', 'es': 'Spain', 'rs': 'Serbia', 'hr': 'Croatia',
    'si': 'Slovenia', 'lt': 'Lithuania', 'gr': 'Greece', 'tr': 'Turkey', 'it': 'Italy', 'au': 'Australia',
    'ar': 'Argentina', 'br': 'Brazil', 'cn': 'China', 'cm': 'Cameroon', 'ng': 'Nigeria', 'cd': 'DR Congo',
    'sn': 'Senegal', 'ba': 'Bosnia and Herzegovina', 'me': 'Montenegro', 'ge': 'Georgia', 'ua': 'Ukraine',
    'ru': 'Russia', 'lv': 'Latvia', 'pl': 'Poland', 'ch': 'Switzerland', 'se': 'Sweden', 'fi': 'Finland',
    'nz': 'New Zealand', 'jp': 'Japan', 'il': 'Israel', 'do': 'the Dominican Republic', 'pr': 'Puerto Rico',
    'bs': 'the Bahamas', 'jm': 'Jamaica', 'gb': 'England', 'ss': 'South Sudan', 'sd': 'Sudan', 'mx': 'Mexico',
    'ae': 'the UAE', 'at': 'Austria', 'be': 'Belgium', 'cz': 'Czechia', 'dk': 'Denmark', 'ee': 'Estonia',
    'mk': 'North Macedonia', 'nl': 'the Netherlands', 'pa': 'Panama', 've': 'Venezuela', 'vi': 'the U.S. Virgin Islands',
    'uy': 'Uruguay', 'tz': 'Tanzania', 'gn': 'Guinea', 'ml': 'Mali', 'gh': 'Ghana', 'ao': 'Angola', 'eg': 'Egypt',
    'za': 'South Africa', 'tw': 'Taiwan', 'kr': 'South Korea', 'ph': 'the Philippines', 'lc': 'Saint Lucia',
    'gf': 'French Guiana', 'cv': 'Cape Verde', 'cg': 'Republic of the Congo', 'lb': 'Lebanon', 'iq': 'Iraq',
    'ir': 'Iran', 'pt': 'Portugal', 'hu': 'Hungary', 'bg': 'Bulgaria', 'ro': 'Romania', 'by': 'Belarus',
    'kz': 'Kazakhstan', 'sk': 'Slovakia', 'cu': 'Cuba', 'ht': 'Haiti', 'tt': 'Trinidad and Tobago', 'gp': 'Guadeloupe',
    'mq': 'Martinique', 'ly': 'Libya', 'ga': 'Gabon', 'ci': 'Ivory Coast', 'ke': 'Kenya', 'cf': 'the Central African Republic',
    'tc': 'Turks and Caicos', 'gy': 'Guyana', 'bz': 'Belize', 'yu': 'Yugoslavia', 'su': 'the Soviet Union',
}
USA_GOLD = {1936, 1948, 1952, 1956, 1960, 1964, 1968, 1976, 1984, 1992, 1996, 2000, 2008, 2012, 2016, 2020, 2021, 2024}
NBA_NICKS = set(FRANCHISE.values())
UNI_TEAM = {'Blazers': 'Trail Blazers'}
ORD = lambda n: f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def norm(n):
    import unicodedata
    n = unicodedata.normalize('NFD', n)
    n = ''.join(c for c in n if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z ]', '', n.lower().replace('.', '').replace("'", '')).strip()


def lines(path):
    out = []
    for ln in open(path):
        ln = ln.strip()
        if ln and not ln.startswith('#'):
            out.append(ln.split('|'))
    return out


DUNK = defaultdict(list)
for y, n in lines(BC + '/dunk.txt'):
    DUNK[norm(n)].append(int(y))
THREE = defaultdict(list)
for y, n in lines(BC + '/three.txt'):
    THREE[norm(n)].append(int(y))
CHAMP = {int(y): t for y, t in lines(BC + '/champs.txt')}
OLY_USA = defaultdict(list)
for y, n in lines(BC + '/olympics_usa.txt'):
    OLY_USA[norm(n)].append(int(y))
OLY_OTHER = defaultdict(list)
for y, bid, country in lines(BC + '/olympics_other.txt'):
    OLY_OTHER[bid].append((int(y), country))

# Card info per B-Ref id: display name (as in our game), positions, best OVR.
card_name = {}
best_ovr = defaultdict(int)
for c in cards:
    bid = match.get(c['slug'])
    if c['slug'] == 'mike-dunleavy':
        bid = 'dunlemi01' if c['year'] < 2000 else 'dunlemi02'
    if not bid:
        continue
    card_name[bid] = c['name']
    best_ovr[bid] = max(best_ovr[bid], c['ovr'])


def season_end(s):
    m = re.match(r'(\d{4})-(\d{2})', s)
    if not m:
        return None
    y0 = int(m.group(1))
    return y0 + 1


facts = {}
draft_rows = defaultdict(list)  # year -> [(pick, bid)]
allstar_count = {}

for bid, rec in data.items():
    f = rec.split('^')
    while len(f) < 15:
        f.append('')
    (bname, nick, pos, flag, born, byear, hs, college, draft, hof, bling, seasons_s, unis_s, amateur, notable) = f[:15]
    name = card_name.get(bid, bname)
    out = []

    seen_keys, seen_text = set(), set()

    def add(t, key, text):
        # One fact per key and per wording: no repeated "Won MVP in the 2010s" or "Born in New York" twice.
        if key in seen_keys or text in seen_text:
            return
        seen_keys.add(key)
        seen_text.add(text)
        out.append((t, key, text))

    # ---- Seasons ----
    seasons = []
    for row in filter(None, seasons_s.split('|')):
        parts = row.split('~')
        while len(parts) < 4:
            parts.append('')
        y, team, games, aw = parts[:4]
        ye = season_end(y)
        if not ye or 'Did not' in team:
            continue
        seasons.append((ye, team, int(games) if games.isdigit() else 0, aw))
    years = sorted({s[0] for s in seasons})
    teams = []
    for ye, team, g, aw in seasons:
        if team in ('2TM', '3TM', '4TM', '5TM', 'TOT'):
            continue
        fr = FRANCHISE.get(team)
        if fr and fr not in teams:
            teams.append(fr)

    # ---- Draft ----
    m = re.search(r'^(.*?), (\d+)(?:st|nd|rd|th) round \((\d+)(?:st|nd|rd|th) pick, (\d+)(?:st|nd|rd|th) overall\), (\d{4}) (NBA|BAA|ABA) Draft', draft)
    if m and m.group(6) != 'ABA':
        dteam, rnd, overall, dyear = m.group(1), int(m.group(2)), int(m.group(4)), int(m.group(5))
        add('draft', f'pick:{overall}', 'No. 1 overall pick' if overall == 1 else f'{ORD(overall)} pick')
        add('draft', f'draftyear:{dyear}', f'Part of the {dyear} draft class')
        add('draft', f'draftdec:{dyear // 10 * 10}', f'Drafted in the {dyear // 10 * 10}s')
        add('draft', f'draftteam:{dteam}', f'Drafted by the {dteam}')
        if rnd >= 2:
            add('draft', 'round2', 'Second-round pick' if rnd == 2 else f'{ORD(rnd)}-round pick')
        elif overall <= 5:
            add('draft', 'top5', 'Top-5 pick')
        elif overall <= 14 and dyear >= 1985:
            add('draft', 'lottery', 'Lottery pick')
        elif overall >= 15:
            add('draft', 'late1st', 'Picked outside the lottery')
        draft_rows[dyear].append((overall, bid))
    elif not draft and years and years[0] >= 1960:
        add('draft', 'undrafted', 'Went undrafted')

    # ---- College / high school ----
    if college:
        # Last school listed is where he finished (junior colleges come first).
        col = [c.strip() for c in college.split(',') if c.strip()][-1]
        add('college', f'college:{col}', f'Played college ball at {col}')
    elif flag == 'us' and years and years[0] >= 1996 and hs:
        add('college', 'prep', 'Went straight from high school to the NBA')
    if hs:
        hs_name = hs.split(' in ')[0].strip()
        if hs_name:
            add('school', f'hs:{hs_name}', f'High school: {hs_name}')

    # ---- Birth ----
    if flag and flag != 'us':
        add('born', 'foreign', 'Born outside the United States')
        if flag in COUNTRY:
            add('born', f'country:{flag}', f'Born in {COUNTRY[flag]}')
    elif flag == 'us' and born:
        parts = [p.strip() for p in born.split(',')]
        if len(parts) >= 2:
            add('born', f'state:{parts[-1]}', f'Born in {parts[-1]}')
            add('born', f'city:{parts[0]},{parts[-1]}', f'Born in {parts[0]}')
    if byear.isdigit():
        y = int(byear)
        add('born', f'byear:{y}', f'Born in {y}')
        add('born', f'bdec:{y // 10 * 10}', f'Born in the {y // 10 * 10}s')

    # ---- Bling ----
    items = [b.strip() for b in bling.split(';') if b.strip()]

    def bl(pattern):
        """Count and single season for a bling item ('3x MVP' or '2016-17 MVP')."""
        for it in items:
            mm = re.match(r'^(?:(\d+)x |(\d{4})-(\d{2}) |(\d{4}) )' + pattern + '$', it)
            if mm:
                if mm.group(1):
                    return int(mm.group(1)), None
                if mm.group(2):
                    return 1, int(mm.group(2)) + 1
                return 1, int(mm.group(4))
        return 0, None

    mvp_years = [ye for ye, t, g, aw in seasons if re.search(r'(^|,)MVP-1(,|$)', aw)]
    mvp_n, _ = bl('MVP')
    if mvp_n or mvp_years:
        n = max(mvp_n, len(set(mvp_years)))
        add('award', 'mvp', 'Won MVP' if n == 1 else f'{n}-time MVP')
        for y in sorted(set(mvp_years)):
            add('award', f'mvpyear:{y}', f'{y} MVP')
            add('award', f'mvpdec:{y // 10 * 10}', f'Won MVP in the {y // 10 * 10}s')
    top5 = sorted({ye for ye, t, g, aw in seasons for k in re.findall(r'(?:^|,)MVP-(\d+)', aw) if 2 <= int(k) <= 5})
    if top5 and not mvp_years:
        add('mvpvote', 'mvptop5', 'Finished top 5 in MVP voting (never won)')
    for ye, t, g, aw in seasons:
        k = re.search(r'(?:^|,)MVP-(\d+)', aw)
        if k and int(k.group(1)) == 2:
            add('mvpvote', f'mvp2:{ye}', f'MVP runner-up in {ye}')
    votes = sum(1 for ye, t, g, aw in seasons if re.search(r'(?:^|,)MVP-\d+', aw))
    if votes >= 3:
        add('mvpvote', 'mvpvotes3', f'Got MVP votes in {votes} seasons')

    for pat, key, text in [
        ('Finals MVP', 'fmvp', 'Finals MVP'),
        ('DPOY', 'dpoy', 'Defensive Player of the Year'),
        ('ROY', 'roy', 'Rookie of the Year'),
        ('MIP', 'mip', 'Most Improved Player'),
        ('6MOY', 'smoy', 'Sixth Man of the Year'),
        ('Scoring Champ', 'ptsc', 'Led the league in scoring'),
        ('AST Champ', 'astc', 'Led the league in assists'),
        ('TRB Champ', 'trbc', 'Led the league in rebounding'),
        ('STL Champ', 'stlc', 'Led the league in steals'),
        ('BLK Champ', 'blkc', 'Led the league in blocks'),
        ('AS MVP', 'asmvp', 'All-Star Game MVP'),
        ('Clutch POY', 'clutch', 'Clutch Player of the Year'),
        ('IST MVP', 'istmvp', 'NBA Cup (In-Season Tournament) MVP'),
    ]:
        n, y = bl(pat)
        if n:
            add('award', key, text if n == 1 else f'{n}x {text}')
            if y:
                add('award', f'{key}year:{y}', f'{text} ({y})')
                add('award', f'{key}dec:{y // 10 * 10}', f'{text} in the {y // 10 * 10}s')

    n, y = bl('All Star')
    if not n:
        n = sum(1 for it in items if it.endswith('All Star'))
    allstar_count[bid] = n
    if n:
        if n == 1:
            add('allstar', 'as1', 'One-time All-Star')
        elif n <= 4:
            add('allstar', 'as2-4', f'{n}-time All-Star')
        elif n <= 9:
            add('allstar', 'as5-9', f'{n}-time All-Star')
        else:
            add('allstar', 'as10', '10+ time All-Star')
    elif len(years) >= 8:
        add('allstar', 'as0long', f'Played {len(years)} seasons, never an All-Star')
    n, _ = bl('All-NBA')
    if n:
        add('honor', 'allnba', 'Made an All-NBA team' if n == 1 else f'{n}x All-NBA')
        first = sum(1 for ye, t, g, aw in seasons if re.search(r'(?:^|,)NBA1(,|$)', aw))
        if first:
            add('honor', 'allnba1', 'First-team All-NBA' if first == 1 else f'{first}x First-team All-NBA')
    n, _ = bl('All-Defensive')
    if n:
        add('honor', 'alldef', 'All-Defensive team' if n == 1 else f'{n}x All-Defensive')
    n, _ = bl('All-Rookie')
    if n:
        add('honor', 'allrookie', 'All-Rookie team')
    if any('75th Anniv' in it for it in items):
        add('honor', 'nba75', 'Named to the NBA 75th Anniversary Team')
    if hof:
        add('honor', 'hof', 'Hall of Famer')
        mm = re.search(r'Inducted as Player in (\d{4})', hof)
        if mm:
            add('honor', f'hofyear:{mm.group(1)}', f'Hall of Fame class of {mm.group(1)}')

    # ---- Titles ----
    n, _ = bl('NBA Champ')
    if not n:
        n = sum(1 for it in items if re.search(r'NBA Champ$', it))
    title_teams = []
    for ye, team, g, aw in seasons:
        if CHAMP.get(ye) == team and g > 0:
            fr = FRANCHISE.get(team)
            if fr and fr not in title_teams:
                title_teams.append(fr)
    if n:
        add('title', 'champ', 'NBA champion' if n == 1 else f'{n}-time NBA champion')
        for fr in title_teams:
            add('title', f'champwith:{fr}', f'Won a title with the {fr}')
        if n >= 5:
            add('title', 'champ5', 'Has 5 or more rings')
    elif len(years) >= 10:
        add('title', 'ringless', 'Never won a title')

    # ---- Contests / Olympics ----
    for y in DUNK.get(norm(name), []) or DUNK.get(norm(bname), []):
        add('contest', 'dunk', 'Won the Slam Dunk Contest')
        add('contest', f'dunkyear:{y}', f'{y} Slam Dunk Contest champion')
    for y in THREE.get(norm(name), []) or THREE.get(norm(bname), []):
        add('contest', 'three', 'Won the 3-Point Contest')
        add('contest', f'threeyear:{y}', f'{y} 3-Point Contest winner')
    usa = sorted({int(x[3:7]) for x in re.findall(r'USA\d{4}', unis_s)})
    usa = [y for y in usa if y % 4 == 0 or y == 2021]  # Olympic years only (not World Cups)
    golds = sorted(set(OLY_USA.get(norm(name), []) or OLY_USA.get(norm(bname), [])))
    if golds:
        add('olympics', 'gold', 'Olympic gold medalist')
        for y in golds:
            add('olympics', f'goldyear:{y}', f'Won Olympic gold in {y}')
    elif usa:
        add('olympics', 'usa', 'Played for Team USA at the Olympics')
    for y, country in OLY_OTHER.get(bid, []):
        add('olympics', 'gold', 'Olympic gold medalist')
        add('olympics', f'goldother:{country}', f'Won Olympic gold with {country}')

    # ---- Teams ----
    for fr in teams:
        add('team', f'team:{fr}', f'Played for the {fr}')
    if len(teams) >= 2:
        a, b = teams[0], teams[1]
        add('team', f'teams:{a}>{b}', f'Started with the {a}, later played for the {b}')
    if len(teams) >= 6:
        add('team', 'journey', f'Played for {len(teams)} franchises')
    if len(teams) == 1 and len(years) >= 8:
        add('team', 'oneteam', f'Spent his whole career with the {teams[0]}')
    if len(years) >= 15:
        add('career', 'long15', f'Played {len(years)} seasons')
    if years:
        d0 = years[0] // 10 * 10
        add('career', f'debutdec:{d0}', f'Debuted in the {d0}s')

    # ---- Jerseys ----
    nums = []
    for u in filter(None, unis_s.split(',')):
        t, _, num = u.partition('#')
        t = UNI_TEAM.get(t, t)
        if not num or t not in NBA_NICKS:  # skip high school, college, Team USA, defunct BAA/ABA labels
            continue
        if num not in nums:
            nums.append(num)
        add('jersey', f'num:{num}@{t}', f'Wore #{num} for the {t}')
    for num in nums:
        add('jersey', f'num:{num}', f'Wore #{num}')

    # ---- Name ----
    parts = name.replace('.', '').split()
    if parts:
        add('name', f'first:{parts[0][0].upper()}', f'First name starts with {parts[0][0].upper()}')
        add('name', f'last:{parts[-1][0].upper()}', f'Last name starts with {parts[-1][0].upper()}')
        if len(parts) >= 2:
            add('name', f'init:{parts[0][0]}{parts[-1][0]}', f'Initials {parts[0][0]}.{parts[-1][0]}.')
        for tok in parts:
            if len(tok) >= 4:
                add('name', f'tok:{tok.lower()}', f'"{tok}" is part of his name')
    if nick:
        tokens = {t.lower() for t in name.replace('-', ' ').split()}
        for nk in [x.strip() for x in nick.split(',')][:4]:
            if nk and not ({t.lower() for t in re.findall(r"[A-Za-z']+", nk)} & tokens) and len(nk) <= 28:
                add('nickname', f'nick:{nk}', f'Nicknamed "{nk}"')

    # ---- Amateur ----
    if "McDonald's All American" in amateur:
        add('amateur', 'mcd', "McDonald's All-American in high school")
    if 'All-America (1st)' in amateur:
        add('amateur', 'aa1', 'First-team All-American in college')
    for award in ('Naismith', 'Wooden'):
        if award in amateur:
            add('amateur', f'col:{award}', f'Won the {award} Award in college')
    for label, key in (('Teammate of the Year', 'teammate'), ('Sportsmanship', 'sportsman'), ('Citizenship', 'citizen')):
        if label in notable:
            add('award', key, f'Won the NBA {label} award' if 'Award' not in label else label)

    # ---- Position ----
    p = pos.split('▪')[0].strip()
    if p:
        first = p.split(',')[0].split(' and ')[0].strip()
        add('position', f'pos:{first}', f'Listed as a {first.lower()}')

    facts[bid] = out

# ---- Draft neighbors: "Drafted ahead of X" (a famous later pick in his class) ----
def fame(b):
    return allstar_count.get(b, 0) * 3 + best_ovr.get(b, 0) / 10

for y, rows in draft_rows.items():
    rows.sort()
    for i, (pick, bid) in enumerate(rows):
        later = [b for p, b in rows[i + 1:] if b != bid]
        earlier = [b for p, b in rows[:i] if b != bid]
        stars = sorted(
            (b for b in later if fame(b) > fame(bid) and allstar_count.get(b, 0) >= 2), key=fame, reverse=True
        )
        for star in stars[:2]:
            facts[bid].append(('draftrel', f'ahead:{star}', f'Drafted ahead of {card_name.get(star, star)}'))
        if earlier:
            star = max(earlier, key=fame)
            if allstar_count.get(star, 0) >= 2:
                facts[bid].append(('draftrel', f'after:{star}', f'Drafted after {card_name.get(star, star)} in the same draft'))

# ---- Output ----
card_map = {}
for c in cards:
    b = match.get(c['slug'])
    if c['slug'] == 'mike-dunleavy':
        b = 'dunlemi01' if c['year'] < 2000 else 'dunlemi02'
    if b and b in facts:
        card_map[c['id']] = b
counts = Counter(k for fs in facts.values() for _, k, _ in fs)
total = sum(len(v) for v in facts.values())
print('players', len(facts), 'facts', total, 'avg', round(total / max(1, len(facts)), 1), file=sys.stderr)
print('types', Counter(t for fs in facts.values() for t, _, _ in fs).most_common(), file=sys.stderr)

esc = lambda s: s.replace('\\', '\\\\').replace("'", "\\'")
with open(ROOT + '/src/data/briefcaseFacts.ts', 'w') as fh:
    fh.write('/**\n * Briefcase hint facts (generated by scripts/briefcase/build_facts.py from Basketball-Reference\n')
    fh.write(' * player pages, Wikipedia contest winner lists and NBA champions). One string per player:\n')
    fh.write(' * facts joined by "|", each "type~key~text". Do not edit by hand.\n */\n')
    fh.write('/* eslint-disable */\n')
    fh.write('/** Card id -> Basketball-Reference player id. */\n')
    fh.write('export const BREF_BY_CARD: Record<string, string> = ' + json.dumps(card_map, separators=(',', ':')) + ';\n')
    fh.write('export const FACTS: Record<string, string> = {\n')
    for bid in sorted(facts):
        s = '|'.join(f'{t}~{k}~{x}' for t, k, x in facts[bid])
        fh.write(f"  '{bid}': '{esc(s)}',\n")
    fh.write('};\n')
