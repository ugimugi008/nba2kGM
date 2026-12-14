# Card attributes build

`build.py` makes `src/data/attributeRows.ts` inputs (run `python3 build.py`, then the generator step in the session notes).

- `k2_*.txt` — each player's best NBA 2K27 version from 2kratings.com (current, classic, all-time, all-decade teams):
  `slug|season end year or -|18 two-digit attributes|height in|weight lb`
- `bb.txt` — Basketball-Reference career years, height, weight for players 2K27 doesn't have.
- `flags.py` — lists cards that look off, for review.

Attribute order: finishing, postControl, midRange, threePoint, freeThrow, ballHandle, passAccuracy, vision,
perimeterD, interiorD, steal, block, offReb, defReb, speed, strength, vertical, stamina.

Heights and weights shown in the game come from Basketball-Reference for every player (`bball_*.txt`:
`slug|first season|last season|height in|weight lb`), matched by name and career years; the attributes
themselves are unchanged by this.
