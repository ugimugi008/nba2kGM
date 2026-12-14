"""Build per-card attributes for 2K Court.

Inputs (in this folder):
  cards.json   every card: 5 ratings, OVR, positions, real season line
  k2.json      2K27 attribute pages from 2kratings (current, classic, all-time, all-decade versions)
  bbref.json   Basketball-Reference player index (height, weight, career years)

Output:
  attributes.json  {cardId: {attr: value}} + heights, plus review rows
"""
import json, math, re, unicodedata
import numpy as np

import os
HERE = os.environ.get('ATTR_DIR', '/home/claude/attr/')
cards = json.load(open(HERE + 'cards.json'))

ORDER = ['finishing','postControl','midRange','threePoint','freeThrow','ballHandle','passAccuracy','vision',
         'perimeterD','interiorD','steal','block','offReb','defReb','speed','strength','vertical','stamina']

# Our attributes, grouped under the five ratings every card already has.
GROUPS = {
    'inside': ['finishing', 'postControl'],
    'shooting': ['midRange', 'threePoint', 'freeThrow'],
    'playmaking': ['ballHandle', 'passAccuracy', 'vision'],
    'defense': ['perimeterD', 'interiorD', 'steal', 'block'],
    'rebounding': ['offReb', 'defReb'],
}
PHYSICAL = ['speed', 'strength', 'vertical', 'stamina']
ATTRS = [a for g in GROUPS.values() for a in g] + PHYSICAL
assert sorted(ATTRS) == sorted(ORDER)

# ---------------------------------------------------------------- 2K27 (one version per player: his best)
versions = {}
for f in ['k2_1.txt', 'k2_2.txt', 'k2_3.txt', 'k2_4.txt']:
    for line in open(HERE + f).read().splitlines():
        if not line:
            continue
        slug, year, digits, h, w = line.split('|')
        vals = [int(digits[i:i + 2]) for i in range(0, 36, 2)]
        versions.setdefault(slug, []).append({
            'year': None if year == '-' else int(year),
            'attrs': dict(zip(ORDER, vals)),
            'height': int(h) or None, 'weight': int(w) or None,
        })

# ---------------------------------------------------------------- Basketball-Reference careers/heights (players 2K lacks)
bb = {}
for line in open(HERE + 'bb.txt').read().splitlines():
    if not line:
        continue
    slug, fr, to, h, w = line.split('|')
    for key in {slug, re.sub(r'-(ii|iii|iv)$', '', slug), slug + '-jr', slug + '-sr', re.sub(r'-jr$', '', slug)}:
        bb.setdefault(key, []).append({'from': int(fr), 'to': int(to), 'h': int(h) or None, 'w': int(w) or None})


def bb_lookup(card):
    rows = bb.get(card['slug']) or []
    if not rows:
        return None
    return min(rows, key=lambda r: 0 if r['from'] - 1 <= card['year'] <= r['to'] + 1 else min(abs(card['year'] - r['from']), abs(card['year'] - r['to'])))

def pick_version(card):
    vs = versions.get(card['slug'])
    if not vs:
        return None, 0
    def cost(v):
        if v['year'] is None:
            return 7.0  # all-time version: the player at his best, era unknown
        return abs(v['year'] - card['year'])
    best = min(vs, key=cost)
    if best['year'] is not None and abs(best['year'] - card['year']) > 22:
        return None, 0  # a namesake from another era (Mike Dunleavy Sr. vs Jr.)
    return best, cost(best)


# ---------------------------------------------------------------- age curve for athletic attributes
def athletic(age):
    if age is None:
        return 0.0
    v = 0.0
    if age < 22:
        v -= (22 - age) * 0.8
    if age > 28:
        v -= (age - 28) * 1.5
    if age > 32:
        v -= (age - 32) * 1.5
    return v


# ---------------------------------------------------------------- stat model (trained on cards that have a close 2K version)
POS = ['PG', 'SG', 'SF', 'PF', 'C']


def features(card, height, weight):
    s = card['stats'] or {}
    f = lambda k, d: s.get(k) if s.get(k) is not None else d
    posv = [0.0] * 5
    ps = [card['pos']] + [p for p in card['sec'] if p != card['pos']]
    for i, p in enumerate(ps):
        posv[POS.index(p)] += 1.0 if i == 0 else 0.5
    tot = sum(posv)
    posv = [x / tot for x in posv]
    three_known = s.get('threePct') is not None and (s.get('threePa') or 0) > 0
    st_known = s.get('spg') is not None
    return [
        1.0,
        card['inside'], card['shooting'], card['playmaking'], card['defense'], card['rebounding'], card['ovr'],
        card['tpt'], card['ft'] if card['ft'] is not None else 75,
        f('ppg', 10), f('rpg', 4.5), f('apg', 2.5),
        f('spg', 0.9), f('bpg', 0.5), 1.0 if st_known else 0.0,
        f('tsPct', 53),
        f('threePct', 33) if three_known else 33, min(f('threePa', 0) or 0, 12), 1.0 if three_known else 0.0,
        height or 79, weight or 215,
        f('age', 27),
        *posv,
    ]


def card_height(card):
    v, _ = pick_version(card)
    if v and v['height']:
        return v['height'], v['weight']
    r = bb_lookup(card)
    return (r['h'], r['w']) if r else (None, None)


heights = {c['id']: card_height(c) for c in cards}

X, Y = [], []
for c in cards:
    v, cost = pick_version(c)
    if v and cost <= 1.0:  # the card's own season (or next door) in 2K27
        h, w = heights[c['id']]
        X.append(features(c, h, w))
        Y.append([v['attrs'][a] for a in ATTRS])
X, Y = np.array(X, float), np.array(Y, float)
# ridge regression, standardized features
mu, sd = X.mean(0), X.std(0)
sd[sd == 0] = 1
sd[0] = 1
mu[0] = 0
Xs = (X - mu) / sd
lam = 3.0
B = np.linalg.solve(Xs.T @ Xs + lam * np.eye(Xs.shape[1]), Xs.T @ Y)
resid = Y - Xs @ B
rmse = np.sqrt((resid ** 2).mean(0))


def stat_pred(card):
    h, w = heights[card['id']]
    x = (np.array(features(card, h, w), float) - mu) / sd
    return dict(zip(ATTRS, (x @ B).tolist()))


# ---------------------------------------------------------------- real FT% → Free Throw rating
def ft_rating(ft):
    return None if ft is None else 30 + (ft - 50) * 1.55


# ---------------------------------------------------------------- build
def clamp(x):
    return max(25.0, min(99.0, x))


def anchor(values, keys, target, fixed=()):
    """Pull the group toward the card's rating while keeping the player's shape.

    The group's level is a strength-weighted mean (his best skills count most). The card
    rating pulls that level 60% of the way (at most 14 points). Going up, the player's best
    skills rise most and his weak ones barely move (Ben Wallace's Perimeter D stays put);
    going down, everything drops, the best skills a little more.
    """
    raw = {k: values[k] for k in keys}
    top = max(raw.values())
    w = {k: math.exp((raw[k] - top) / 6.0) for k in keys}
    wmax = max(w.values())
    level = sum(w[k] * raw[k] for k in keys) / sum(w.values())
    delta = max(-14.0, min(14.0, 0.6 * (target - level)))
    out = {}
    for k in keys:
        if k in fixed:
            out[k] = raw[k]
            continue
        g = w[k] / wmax if delta > 0 else 0.5 + 0.5 * w[k] / wmax
        out[k] = clamp(raw[k] + delta * g)
    return out, delta


out, review = {}, []
for c in cards:
    v, cost = pick_version(c)
    pred = stat_pred(c)
    s = c['stats'] or {}
    age = s.get('age')
    raw = {}
    if v:
        w2k = 0.9 if cost <= 1.0 else 0.7 if cost <= 4 else 0.55
        base = dict(v['attrs'])
        # Same player, other season: move his athleticism along his age curve.
        if cost > 1.0 and age is not None:
            vage = age + ((v['year'] if v['year'] else c['year']) - c['year']) if v['year'] else 27
            d = athletic(age) - athletic(vage)
            for k, m in (('speed', 1.0), ('vertical', 1.0), ('stamina', 0.5)):
                base[k] = base[k] + d * m
        for k in ATTRS:
            wk = w2k
            # Shooting range changes over a career (Brook Lopez): trust this season's attempts more.
            if k == 'threePoint' and cost > 1.0 and (s.get('threePa') is not None):
                # Barely shot threes that season (2016 Brook Lopez): his later range doesn't count.
                wk = min(wk, 0.15 if s['threePa'] < 1.0 else 0.4)
            raw[k] = wk * base[k] + (1 - wk) * pred[k]
        source = '2K27' + (' (same season)' if cost <= 1.0 else '')
    else:
        raw = dict(pred)
        source = 'stats'
    ftr = ft_rating(c['ft'])
    ftr = None if ftr is None else clamp(ftr)
    if ftr is not None:
        raw['freeThrow'] = ftr
    final, shifts = {}, {}
    for g, keys in GROUPS.items():
        vals, shift = anchor(raw, keys, c[g], fixed=('freeThrow',) if ftr is not None else ())
        final.update(vals)
        shifts[g] = shift
    for k in PHYSICAL:
        final[k] = clamp(raw[k])
    # Hardly shot threes that season (with a 3-point line): range unproven, cap it.
    if c['year'] >= 1980 and s.get('threePa') is not None and s['threePa'] < 0.5:
        final['threePoint'] = min(final['threePoint'], 62.0)
    final = {k: int(round(val)) for k, val in final.items()}
    h, w = heights[c['id']]
    out[c['id']] = {'a': final, 'h': h, 'w': w, 'src': source}
    review.append({'card': c, 'final': final, 'shifts': shifts, 'source': source, 'h': h, 'w': w})

json.dump(out, open(HERE + 'attributes.json', 'w'))
json.dump({'rmse': dict(zip(ATTRS, rmse.round(1).tolist())), 'trainRows': len(X)}, open(HERE + 'model.json', 'w'))
json.dump(review, open(HERE + 'review.json', 'w'))
print('cards', len(out), 'train rows', len(X))
print('stat-model error (rating points):', dict(zip(ATTRS, rmse.round(1).tolist())))
from collections import Counter
print(Counter(r['source'].split(' (')[0] for r in review))
print('missing height', sum(1 for r in review if not r['h']))
