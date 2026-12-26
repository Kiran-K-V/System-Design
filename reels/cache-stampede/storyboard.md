# Storyboard: cache stampede (9:16, English)

Lesson: `src/content/lessons/05-caching/invalidation-stampede.mdx`. The lines, visuals and camera moves are in `script.json`.

Status: built. This file is the plan. `scene/camera.js` and `scene/state.js` hold what the film does.

## Hero object
One glowing glass cache lamp on a stone information desk. It stands between a crowd and a database vault.
- The crowd is always in front. The vault is always behind. The lamp is always in the middle.
- Lamp colour shows its state: blue-white is fresh, amber is old, dust is gone.
- The vault shows load with its gears: sleep, turn, grind, jam.
- The figures are simple people shapes. Use one instanced mesh.
- Keep captions in the lower third. Keep the lamp in the upper middle.

## The place: a station hall at night
Every background object shows a part of the system. Remove anything that does not.

| Object | Meaning |
|---|---|
| Information desk with the lamp | The cache |
| Archive vault, with tall shelves of record drawers behind its door | The database and its data |
| Hall clock | The timer on the copy. It runs down with the lamp ring |
| Flip board | Live state: the key that people ask for, the year 2010, the number of trips |
| Roof lights | Health of the site. They dim under load, and go out when the site goes off |
| Far doors | Traffic. New travellers come in here |

## Materials
- Lamp: thick glass with small bubbles and scratches, a brass frame, and light that spreads inside the glass.
- Vault: brushed steel, oil on the gear teeth, worn paint, rivets. Rust shows near the crack.
- Desk and floor: polished stone with veins. The floor is a little wet, so it mirrors the lamp and the red error light.
- Cards: paper fibre, soft edges, printed ink. Error cards have a scorched edge.
- Travellers: coats in wool and canvas, in muted colours, so the lamp stays the brightest object.
- Air: dust in the light beams. More dust when the crowd runs.
- Build these as colour, roughness and bump maps from a seeded canvas. Each frame must stay repeatable.

## Camera
The first reel kept one front angle, with a turn of about 6 degrees and a fixed centre. This reel needs a free camera.
- Use keys for position, target and lens width. Join them with smooth curves, so one move flows into the next.
- Each line has its own move. See `camera` in `script.json`.
- Zoom in for a cause: a timer, a gear, a token. Zoom out for a result: the crowd, the loop, the dark hall.
- The camera speed follows the load. Slow in beat 2, fast in beats 3 to 5, calm in beat 6.
- One locked shot only: the lamp is gone (l07). The stillness then has a meaning.
- Use depth of field on close shots. Use motion blur on whip moves.
- On fast moves, the subject stays inside the middle 60% of the frame, clear of the captions.

## Beats

| Beat | Lines | Accent | What the viewer learns | Exit and match cut |
|---|---|---|---|---|
| 1 Hook | l01-l03 | red `#FF4D4F` | A cache can take down its own database | The crash rewinds. The lamp lights again |
| 2 Calm | l04-l05 | cyan `#22C3E6` | What a cache does | The light threads pull in and become the timer ring |
| 3 Expiry | l06-l09 | amber `#F5A623` | One expired key sends everyone to the database | The title letters break into request cards |
| 4 Loop | l10-l12 | orange `#FF7A45` | A slow rebuild makes the crowd bigger | The red loop shrinks into the hall board, which flips to 2010 |
| 5 Facebook | l13-l16 | red `#FF4D4F` | Treating errors as bad values keeps the loop alive | Black. The switch lever becomes the gate |
| 6 Fix | l17-l21 | green `#34C77B` | One rebuilds. The rest wait or use the old copy | The "1" on the board turns into the lamp flame |
| 7 Close | l22-l23 | white-gold `#FFE3A3` | Ask what happens when the cache is empty | The pose matches frame 0 |

## Sound
- Crowd noise rises with the crowd. It is the tension bed for beats 3 to 5.
- Full silence at two points only: the copy is gone (l07), and the site is off (l16).

## Facts
- Source for beats 1 and 5: https://engineering.fb.com/2010/09/23/uncategorized/more-details-on-today-s-outage/
- Facebook was down or unreachable for many users for about 2.5 hours.
- That outage did not start with an expired timer. It started with a value that looked invalid. Beat 3 shows the general case, and beat 5 shows the Facebook case. Do not mix them in the picture.
- The token in beat 6 is not how Facebook ended this outage. It stopped the traffic, then turned off the system that corrected the values. The hall board must not show 2010 in beat 6.
- "A thousand" in l10 and l20 is an example number, not a Facebook number.
