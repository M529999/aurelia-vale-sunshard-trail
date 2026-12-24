# aurelia-vale-sunshard-trail

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/M529999/aurelia-vale-sunshard-trail/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/M529999/aurelia-vale-sunshard-trail/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Aurelia Vale — The Sunshard Trail**, an original isometric open world in a single canvas. Explore a river vale on foot or in the Dune Runner: Emberwick Market with its fountain and striped stalls, the golden Sunspire, Lumen Harbour and its lighthouse, windmill farms, a crystal observatory, the Ember Forge under its volcano, a ruined arch and the Skybridge. Follow a five-quest trail, gather five sunshards, light the harbour beacon, and bring the dawn back — with a full map, minimap, compass, dotted route guidance, a day/night cycle with aurora, rain on demand, NPCs, wildlife, boats and synthesised sound. No assets and no network requests: every pixel is drawn by `game/src/main.js`.

**Controls:** WASD/arrows walk · Shift sprint · Space hop · E talk / drive / kindle the beacon · M full map · R rain · click sets a waypoint route · drag to look around · mouse wheel zooms. In the Dune Runner: W/S drive and brake, A/D steer, E hops out.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. `main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
