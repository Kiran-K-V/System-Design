# Reel: how AI got here (English, 100 s, 1080x1920)

The voice is the clock. Picture and sound both read `motion/scene/lines.json`. The older Malayalam script, timing and audio are in `ml/`.

1. Edit `script.json`. Use `|` to split a line into caption chunks. `tts` and `caption` need the same number of chunks.
2. `<python with faster-whisper> record.py sunny_en_social [beats to redo]` records each beat as one passage and times every word. The Sarvam key is in `~/.config/sarvam/env`.
3. If a trigger word changed, update it in `motion/scene/timing.js`.
4. In `motion/`: `npm install`, then `node scene/export-cues.mjs`.
5. In `motion/`: `node film.mjs scene/index.html --sheet 36` to review, `--out out/film_en.mp4` to render.
6. `python3 mix.py` makes `audio/mix.wav`.
7. `ffmpeg -i motion/out/film_en.mp4 -i audio/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k how-ai-got-here-en.mp4`
