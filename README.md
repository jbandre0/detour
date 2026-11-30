# Wayfarer

Travel tracker: countries, states/provinces, places, experiences, trips, ratings, head-to-head ranking.

## Quick start
```
npm install
npm run dev
```
Then Settings > Restore from file > `data-import/yasin-detour-backup-2026-11-28.json` > Replace.

## Working on it with Claude Code
1. `cd` into this folder and run `claude`.
2. Open `docs/PROMPTS.md` and paste the Phase 1 prompt.
3. Approve the plan, let it build, test, then move to the next phase.

`CLAUDE.md` is loaded automatically and holds everything Claude Code needs to know.
`docs/PLAN.md` is the roadmap.

Map data: Natural Earth (public domain), simplified with mapshaper. See `scripts/`.
