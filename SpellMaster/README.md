# Spell Master

Production: https://spellmaster-three.vercel.app/

A spelling and vocabulary game for Swedish students. Two modes:

- **Stavning (spelling)** in Swedish, English or Spanish. A word is shown with its tricky part missing (`A···TID`) and you pick the right spelling (`L` / `LL`). Hand-made banks in `words.js`: 121 Swedish, 108 English, 85 Spanish words.
- **Glosor (vocabulary)** for English or Spanish. A word in that language is shown with 1–3 letters missing. After you answer, the right letters and the Swedish translation appear. Use the built-in list (`vocab.js`) or import a public exercise from glosor.eu.

Scoring: 100 + up to 100 speed bonus + level bonus, times the streak multiplier (×2 at 3 in a row, ×3 at 6, ×4 at 10, ×5 at 15). 3 lives; a new level every 8 correct words, with less time per word. Missed words are listed at the end. Time per word can be Snabb (fast), Lugn (double time) or Ingen (no timer, no speed bonus; records are kept per setting). Text size can be set on the home screen or with the Aa button during a game. Keys 1–3 answer, Enter starts, Esc quits.

## Files

- `words.js` – spelling banks. Mark the tricky part as `{correct|wrong|wrong}`, e.g. `'a{ll|l}tid'`. Wrong options must not form another real word.
- `vocab.js` – built-in word pairs `[word, Swedish]`.
- `blanks.js` – picks which letters to hide in a vocabulary word and makes believable wrong options from common mix-ups in that language.
- `glosor.js` + `api/glosor.mjs` – Glosor.eu import. The serverless function fetches the page (only `https://glosor.eu/ovning/…` links), the browser reads the word pairs.
- `game.js` – scoring rules. `app.js` – UI.

## Run and test

```bash
node SpellMaster/server.cjs   # http://127.0.0.1:4181, includes /api/glosor
node SpellMaster/game.test.cjs
```

## Deploy

Vercel project `filiplindstromens-projects/spellmaster`. Git deployments are turned off for it (the repo root builds the whole hub), so deploy from the repo root with:

```bash
node scripts/package-spellmaster.mjs
npx --yes vercel@latest --cwd .deploy/spellmaster --prod --scope filiplindstromens-projects
```
