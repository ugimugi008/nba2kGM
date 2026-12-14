import json
rev = json.load(open('review.json'))
GUARD = {'PG', 'SG'}
BIG = {'PF', 'C'}
flags = []
for r in rev:
    c, f, s = r['card'], r['final'], r['card']['stats'] or {}
    pos = {c['pos'], *c['sec']}
    why = []
    if pos <= BIG and f['steal'] > f['block'] + 10:
        why.append(f"big man with Steal {f['steal']} well above Block {f['block']}")
    if pos <= GUARD and f['block'] > f['steal'] + 5:
        why.append(f"guard with Block {f['block']} above Steal {f['steal']}")
    if c['year'] >= 1980 and f['threePoint'] >= 80 and s.get('threePct') is not None and (s.get('threePa') or 0) >= 2 and s['threePct'] < 30:
        why.append(f"Three-Point {f['threePoint']} but shot {s['threePct']}% from three that season")
    for g, d in r['shifts'].items():
        if abs(d) >= 12:
            why.append(f"2K's {g} is far from the card's {g} rating ({c[g]}); moved {d:+.0f}")
    if r['source'] == 'stats' and c['ovr'] >= 88:
        why.append('not in 2K27: worked out from his stats only')
    if f['perimeterD'] >= 90 and pos <= BIG and 'SF' not in pos:
        why.append(f"center/PF with Perimeter D {f['perimeterD']}")
    if why:
        flags.append({'id': c['id'], 'name': c['name'], 'ed': c['ed'], 'ovr': c['ovr'], 'why': '; '.join(why)})
json.dump(flags, open('flags.json', 'w'))
print(len(flags))
from collections import Counter
print(Counter(w.split(' ')[0] + ' ' + w.split(' ')[1] for fl in flags for w in fl['why'].split('; ')).most_common(12))
for fl in sorted(flags, key=lambda x: -x['ovr'])[:30]:
    print(fl['ovr'], fl['name'], fl['ed'], '-', fl['why'])
