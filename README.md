# 2K Court

Head-to-head NBA spin-draft game: spin a franchise + season, draft a 13-man roster 1-by-1, set your rotation, and watch SimCast Live play it out. Play a friend with a **Party Code** (no sign-in) or practice against a CPU GM.

## Deploy to Vercel

1. **Import the repo** in Vercel (Add New → Project). The settings are picked up from `vercel.json` (Vite, output `dist`), so you don't need to change anything.
2. **Add storage for Party Codes.** In the project, open **Storage → Create / Connect → Upstash for Redis** (the free plan is enough) and connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. **Redeploy** so the new environment variables take effect.
4. Check `https://<your-app>.vercel.app/api/health`. It should show `{"ok":true,"storage":"upstash"}`.

Without step 2, practice mode still works, but creating a Party Code shows a message asking you to add storage. Party rooms must live in a shared store because Vercel runs each API request on whichever serverless instance is free.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000 (rooms kept in memory; no Redis needed)
npm test           # rules, sim engine, spin draft
```

To try the real storage locally, put `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `REDIS_URL`) in `.env.local` and run with those variables exported.

## How Party Code sync works

- `server/vercel/*.ts` (Vercel functions) and `server.ts` (local Express) both call `server/partyHandler.ts`.
- `api/*.js` is **generated** by `npm run build:api` (esbuild bundles the server plus the shared game data from `src/`). After changing anything under `server/` or the player data, run `npm run build:api` and commit the result. `npm test` fails if the bundle is out of date.
- The rules for joining, turn order, re-spin budget, picks (including duplicate versions, Spiral tiers and the Ceiling 85/80 caps), lineups, shared SimCast playback and series all live in `server/partyLogic.ts`.
- Rooms are stored in Redis with a revision number. Every write is an atomic compare-and-set, so two players acting at the same moment (for example both locking lineups) can't overwrite each other.
- Clients poll `GET /api/party/:code?since=<rev>` about once a second. The server answers `204` when nothing has changed, which keeps Redis usage low. Polling slows down when the tab is in the background.
- Rooms expire 6 hours after the last action. Refreshing the page resumes your match.

## Salary Cap and Steal or Protect

Choose **Salary Cap** in the draft format row for a $150M budget per GM and the full player vault. Each side drafts 13 players. The maximum pick price reserves $3M per future roster spot. Turn off **Affordable only** to see cards outside your budget. Salary is based on the card's OVR and applies at draft time only.

Choose **Steal or Protect** in the series row for a best-of-seven series with any 13-player draft. After each non-clinching game, continue from the results screen. Both GMs must be ready in Party Code games. The winner locks three players, then the loser can take one unprotected player in exchange for one of their own or pass. A swap rebuilds both rotations. Review them in Lineup Lab before the next game. In practice the CPU protects its three highest-rated players and trades only for an upgrade.

## Full Roster Auction

Select Full Roster Auction in the lobby to open the full historical vault. Blacktop Auction remains the separate five-on-five mode. You can play the full auction against a CPU or in a Party Code room, including a Steal or Protect series.

Each GM has $200 for 13 players. Nominate a player for $1, then alternate raises or pass to sell. Use the bid field for any whole-dollar raise. A sale closes automatically when the other side cannot raise. Max bid leaves $1 for each future roster spot. Expand either roster to check sale prices. A player can only be bought once across all editions. Nominations alternate regardless of who wins. A full roster leaves the other team free to finish for $1 per signing.

## Scouting and game plans

Inspect a player to see the season profile. Tendencies are estimated from the supplied season numbers and card skills. They influence possession selection, playmaking, shooting, free throws, rebounding and transition. The multipliers describe relative weights, not guaranteed box scores. The simulation uses the same game seed in both views.

Choose an offense and coverage in Lineup Lab or at halftime. Pick & roll pairs the primary handler with a strong finisher. Motion rewards passing. Isolation gives more attempts to a creator. Five out trades offensive boards for spacing. Point center puts a passing big in charge. Try Drop against rolls, Switch all against screens, Blitz against weak passers, 2–3 zone against drivers, or Box & one against a single scoring threat. Read the matchup notes in SimCast and check the postgame breakdown.

## Vercel checks for this version

Keep package.json, vercel.json, api/, server/, scripts/, src/ and public/ at the repository root. The Vercel build runs npm run build, which regenerates the two API files and builds dist/. Keep the server functions alongside the frontend. Party Codes require a shared Redis connection using the variables listed above. Never put those credentials in a VITE_ variable.

Run node scripts/check-vercel.mjs after the build for an offline smoke test of the bundled functions. It uses an isolated in-memory store and checks the missing-storage response. After deploying, check /api/health for ok=true with redis or upstash, then join from two devices and verify both see the same auction and balance.

## Risk It All

Select Risk It All for a 13-player alternating draft in practice or a party. Safe always draws 80–85. Risky draws 72–79 (35%), 80–85 (40%) or 86–92 (25%). Jackpot draws 69–76 (50%), 77–85 (25%), 86–92 (15%) or 93–99 (10%). A band is chosen first, then a random available card in it. Empty bands are excluded and the remaining probabilities are scaled proportionally. Signing one edition removes every version of that player from both teams.

Use each perk once. Scout restricts the initial draw to a position. Double Down offers two different players. Insurance discards the offer for a fresh draw from the same lane without a position restriction. Last Chance rerolls your final offer in Jackpot. Inspect a card before signing. Party rolls are resolved on the server.

## Roles and rotation fit

In Lineup Lab, select individual duties or use Suggest roles. Auto leaves the normal decisions to the simulation. A player can have several roles except first and second option together. Sixth man must be a reserve. Only active players can hold roles. Fatigue and foul-outs still matter.

Optimize fit tries lineup changes using complementary skills, positional fit and overall talent. It keeps the minutes of each rotation slot, so review assignments after swapping. The bench comparison uses the five reserves with the most minutes. During play the simulator evaluates the five actually on court, including floor spacing, passing, creator overlap, ball handling, and rim and perimeter defense.
