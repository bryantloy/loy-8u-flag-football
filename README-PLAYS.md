# OB Broncos — Plays tab (replaces Chat)

## What it does
- **Plays** replaces **Chat** in the bottom bar and on the Home screen. Chat messages are not deleted; the tab is just hidden.
- **Everyone (approved members):** browse published plays, filter Core / Plus / Other, open a play and tap a color under "Show my route" to fade everyone else's route.
- **Coaches:** New play (formation, drag players, route tree with 3/5/8-yard depths, QB hand off / pitch / fake / roll out), Edit, Duplicate, Mirror (saves a flipped copy as a draft), Publish / Unpublish, Delete (tap twice).
- **Print wristbands (coaches):** pick plays, choose copies, print. Cards are 4.25″ × 2.3″ (4 plays each) for 4.33″ × 2.36″ wristband windows. Print at 100% / actual size.

## Files
- `broncos-plays.js`, `broncos-plays.css`: the module, loaded after `broncos-v9.js` in `index.html`.
- `ADD-PLAYS.sql`: creates `football.plays` with row-level security. Already applied to **bryants-fun-projects**.
- `SEED-PLAYS.sql`: loads the 12 starting plays (published). Already applied; safe to re-run.

## Security
- Coaches (`football_private.is_coach`) can create, edit and delete plays.
- Approved members (`football_private.is_member`) can only read plays marked published.
- Anonymous users have no access.
