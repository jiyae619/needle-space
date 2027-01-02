# Checking a change

How to prove a change works, on this computer, without touching live data.

`.env.local` points at the **live** database, and a normal local run writes to it: every typed search is logged, and `/admin` saves are real. So check in **sample mode**: the same app with every key blanked, serving the 6 cafes in `src/lib/sample-data.ts`.

## 1. Start in sample mode

From the project root, in the background. Port 3107 must be free (`lsof -nP -iTCP:3107 -sTCP:LISTEN` prints nothing); if it is taken, use another number throughout:

```bash
env $(grep -oE '^[A-Z_]+=' .env.example) PORT=3107 npm run preview > "${TMPDIR:-/tmp}/needle-preview.log" 2>&1
```

It builds, then serves, in about 80 seconds. Run one build at a time (8 GB Mac).

Ready when the log has both lines:
- `[getCafes] USE_SAMPLE_DATA is true` proves the live database is out of reach. If it is missing, stop the server and report it: opening pages would use live data.
- `Ready in`

`Module not found` means the installed packages are behind `package-lock.json`: run `npm ci --prefer-offline`, then start again.

After any code edit, stop the server and start again: it serves the last build.

## 2. Look at the screens

Use a 390px wide window, then 1280px; add 320px when the change affects layout. Always open the screen the change touches, plus these five. If the change touches a menu or popup, open each one and measure that it stays inside the window.

| Screen | Right when |
|---|---|
| `/` | Cup on top, the order sentence, then tickets. Shows "0 of 6 cafes fit your order": sample cafes show no noise data, and the default order asks for quiet. |
| `/explore` ("See all") | "All 6 orders up." and 6 tickets. `/explore?outlets=every_table` shows 2: Victrola and Ada's. |
| `/explore?view=map` | "Map unavailable". The real map needs a key. |
| `/cafe/2` | Victrola Coffee Roasters, work score 4.5, a week of hours. Save changes the heart in the header to 1, and `/saved` lists it. |
| `/explore`, type a search | "AI search unavailable — showing all cafes" and 6 tickets. One 500 from `/api/search` in the console is expected here. |

Done when each screen matches its row, has no sideways scroll at 390px, and shows no console error beyond that one.

## 3. Run the checks

`npm test`, `npm run lint` and `npx tsc --noEmit`, the same three that run on every pull request.

## 4. Report and stop

Stop the server you started; the background command then ends with exit code 143, which is normal:

```bash
lsof -tiTCP:3107 -sTCP:LISTEN | xargs kill
```

The build leaves only git-ignored files, so there is nothing to clean up, but the next normal run must rebuild (`npm run preview`, not `npm run start`) or it will show the sample cafes.

List these as **Not checked** when the change touches them, because sample mode cannot show them: the real map, AI search results and ranking, sign-in and synced saves, `/admin`, emails, cafe photos.
