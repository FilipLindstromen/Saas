# Spell Master

A Swedish spelling game. Each word is shown with its tricky part missing (`A···TID`), and you pick the right spelling (`L` or `LL`).

- 121 common Swedish words: double consonants, ck/k, sje-, tje- and je-sounds, å/o, ä/e, x/ks, ng/gn, loanwords
- Score: 100 + up to 100 speed bonus + level bonus, times the streak multiplier (×2 at 3 in a row, ×3 at 6, ×4 at 10, ×5 at 15)
- 3 lives, a new level every 8 correct words, less time per word each level
- Missed words are listed at the end to practise; best score is saved per language
- Keys 1–3 answer, Enter starts, Esc quits

Add a language by adding an entry to `LANGUAGES` in `words.js`. Mark the tricky part as `{correct|wrong|wrong}`, e.g. `'a{ll|l}tid'`. Wrong options must not form another real word.

## Run and test

```bash
node SpellMaster/server.cjs   # http://127.0.0.1:4181
node SpellMaster/game.test.cjs
```

## Deploy

Production: https://spellmaster-three.vercel.app/ (Vercel project `filiplindstromens-projects/spellmaster`). From the repo root:

```bash
mkdir -p .deploy/spellmaster && cp SpellMaster/{index.html,style.css,app.js,game.js,words.js,icon.svg} .deploy/spellmaster/
npx --yes vercel@latest --cwd .deploy/spellmaster --prod --scope filiplindstromens-projects
```

It is also copied into the SaaS hub build at `/SpellMaster/`.
