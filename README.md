# Ashen Banner — Turn-Based Tactics

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kongkong070/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kongkong070/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics campaign that plays offline in a desktop
browser from its own static files — no network, no libraries, no build step.
Built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

![Ashen Banner cover](screenshots/1-cover.jpg)

## The game

Lead Kael's company of six heroes across three chapters — a river ambush at dawn,
a sand-fort siege at dusk, and Warlord Vex's frozen keep at night. Each chapter
has its own objective: rout the raiders, seize the fort, defeat the warlord.

- **Grid tactics**: 11×8 maps with forests, hills, rivers and bridges, villages,
  forts and keeps. Terrain grants DEF/avoid, forts heal, villages pay gold.
- **Six classes, six abilities**: Lord (Rally), Knight (Shield Wall), Archer
  (Longshot), Mage (Fireball splash), Cleric (Mend), Cavalier (Gallop + Charge).
- **Honest combat**: movement range in blue, attack range in red, dotted path
  preview, and a full forecast (damage, hit, crit, counterattack, follow-up
  strikes at +4 SPD) before you commit.
- **Enemy AI** that secures kills, pressures your lord and healer, uses terrain,
  and calls reinforcements — plus a threat-range overlay (R) so you can plan.
- **Campaign growth**: XP, level-ups that carry between chapters, gold, star
  ratings, chapter select, and progress saved locally.
- **Polish**: hand-drawn canvas sprites and terrain, phase banners, particles,
  floating damage numbers, screen shake, and a fully synthesized WebAudio
  soundtrack of horns, steel, bows and magic. Keyboard and mouse supported.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. Controls: click a hero,
click a blue tile to move, choose Attack/Ability/Wait from the menu. Keys:
arrows/WASD cursor, Enter select, Tab next hero, R threat range, E end turn,
Esc cancel, M mute, H help.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`:
  `data.js` missions/classes, `rules.js` movement/combat/AI, `render.js`
  canvas drawing, `audio.js` WebAudio synth, `main.js` state and input)
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via the kit's `vendor/makefun-game.ts`
- `screenshots/` — four real renders (`?shot=cover|dunes|boss|victory`)
- `serve.ts` — tiny local static server for play-testing

## License

MIT — see [LICENSE](LICENSE).
