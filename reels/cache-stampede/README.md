# Reel: cache stampede (English, 82 s, 1080x1920)

Lesson: `src/content/lessons/05-caching/invalidation-stampede.mdx`. The voice is the clock. Picture and sound both read `scene/lines.json`. The renderer, fonts and voice client come from `../how-ai-got-here`, so run `npm install` in `../how-ai-got-here/motion` first.

1. Edit `script.json`. Use `|` to split a line into caption chunks. `tts` and `caption` need the same number of chunks.
2. `<python with faster-whisper> record.py sunny_en_social [beats to redo]` records each beat and times every word. The Sarvam key is in `~/.config/sarvam/env`.
3. If a trigger word changed, update it in `scene/clock.js`.
4. `node scene/export-cues.mjs`, then `python3 mix.py`, make `audio/mix.wav`.
5. From `reels/`: `node how-ai-got-here/motion/film.mjs cache-stampede/scene/index.html --stills 14.5,31.5` to review, `--workers 2 --out cache-stampede/out/film.mp4` to render.
6. Join `out/film.mp4` and `audio/mix.wav` with ffmpeg. The site copy is 720x1280 in `public/reels/`.

| File in `scene/` | What it holds |
|---|---|
| `clock.js` | Spoken word to time, and the sound cues |
| `state.js` | What every object does at time t |
| `camera.js` | The shots |
| `hall.js`, `props.js`, `crowd.js`, `fx.js`, `tex.js` | The hall, the lamp and vault, the people, the effects, the textures |

Use two workers on a 2 GB graphics card. Three filled its memory, and the cracks on the vault disappeared without an error.

`--check` can report DIFFERENT. In the last test that was 2 pixels, each off by one level, from GPU rounding.
