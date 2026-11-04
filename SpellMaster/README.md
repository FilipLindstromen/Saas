# Spell Master

Production: https://spellmaster-three.vercel.app/

A spelling and vocabulary game for Swedish students. All modes are picked on the home screen:

- **Stavning (spelling)** in Swedish, English or Spanish. A word is shown with its tricky part missing (`A···TID`) and you pick the right spelling (`L` / `LL`). Hand-made banks in `words.js`: 121 Swedish, 108 English, 85 Spanish words.
- **Glosor (vocabulary)** for English or Spanish. A word in that language is shown with 1–3 letters missing. The Swedish translation shows either after you answer or the whole time as a hint ("Svenska ordet" setting).
- **Flash** (from LinguaFlash). Speed reading: Swedish and the foreign word flash one at a time, with the focus letter kept in one spot. Speed 100–600 words/min, four color styles, Swedish as a small hint above the word, read-aloud (browser voice or ElevenLabs), Pexels photo backgrounds, and extra options (Swedish last, recall pause, sentences in chunks, repeat each pair 10 times, speed up).
- **Flerval (multiple choice)**. A Swedish word, pick the translation of four. Scored like the spelling game (speed bonus, streak multiplier up to ×5).
- **Mix**. Three pairs in Flash, then a multiple-choice question about one of them.
- **Bento**. Find the photo tile with the translation. 100–1,000 points per match (faster is more), −100 for a wrong tile.

Glosor, Flash, Flerval, Mix and Bento share one word list per language: the built-in list (`vocab.js`), an exercise imported from glosor.eu, or your own list ("Egen": one `svenska - english` pair per line). Flash, Flerval, Mix and Bento can run through the list once or for 1–5 minutes.

Spelling/Glosor scoring: 100 + up to 100 speed bonus + level bonus, times the streak multiplier (×2 at 3 in a row, ×3 at 6, ×4 at 10, ×5 at 15). 3 lives; a new level every 8 correct words, with less time per word. Time per word can be Snabb (fast), Lugn (double time) or Ingen (no timer, no speed bonus; records are kept per setting). Missed words are listed at the end. Text size can be set on the home screen or with the Aa button in a game.

Works in portrait and landscape: in landscape the home screen, the games and the results use two columns.

Keys: 1–4 answer (1–6 in Bento), Enter starts, Esc quits. In Flash/Mix: space pauses, + / − change speed, R restarts.

## Files

- `words.js` – spelling banks. Mark the tricky part as `{correct|wrong|wrong}`, e.g. `'a{ll|l}tid'`. Wrong options must not form another real word.
- `vocab.js` – built-in word pairs `[word, Swedish]`.
- `blanks.js` – picks which letters to hide in a vocabulary word and makes believable wrong options from common mix-ups in that language.
- `glosor.js` + `api/glosor.mjs` – Glosor.eu import. The serverless function fetches the page (only `https://glosor.eu/ovning/…` links), the browser reads the word pairs.
- `pairs.js` – word-pair logic from LinguaFlash: own-list parsing, Flash/Mix word streams, focus letter, colors, Bento rounds.
- `media.js` + `api/speech.mjs`, `api/pexels.mjs`, `api/image-query.mjs` – read-aloud and photos.
- `game.js` – scoring rules. `app.js` – home screen, Stavning/Glosor game, results. `quiz.js`, `flash.js`, `bento.js` – the other modes.

## Run and test

```bash
node SpellMaster/server.cjs   # http://127.0.0.1:4181, includes the /api endpoints
node SpellMaster/game.test.cjs
```

The local server reads `PEXELS_API_KEY` and `ELEVENLABS_API_KEY` from the repo's root `.env`.

## Deploy

Vercel project `filiplindstromens-projects/spellmaster`. Git deployments are turned off for it (the repo root builds the whole hub), so deploy from the repo root with:

```bash
node scripts/package-spellmaster.mjs
npx --yes vercel@latest --cwd .deploy/spellmaster --prod --scope filiplindstromens-projects
```

Photos need `PEXELS_API_KEY` and ElevenLabs voice needs `ELEVENLABS_API_KEY` (optional `ELEVENLABS_VOICE_ID`, `_EN`, `_ES`) set as environment variables on the Vercel project. Without them those features show a message and the rest works.
