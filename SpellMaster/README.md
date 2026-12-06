# SkrollSkola

Production: https://spellmaster-three.vercel.app/ (formerly Spell Master; the folder, Vercel project and `spellmaster.*` storage keys keep the old name so saved progress stays)

Bite-sized learning for kids and teens, built on the interactions they already use every day: scrolling, swiping and tapping an answer. One small thing at a time — a word, a fact, a question.

**Scroll to the next question.** In Stavning, Glosor, Flerval, Lyssna, Bygg ordet, Skriv and Duell the answered card waits until you scroll it away, like a feed (`scrollnext.js`): drag up on a phone, scroll the wheel or trackpad, press ↓ / space / Enter, or tap the "↓ Scrolla vidare" pill. Nothing scrolls before you answer. Modes where scrolling doesn't fit keep their own flow: Svep (the swipe is the answer), Flash (hands-off speed reading), Bento and Memory (tile grids) and Flöde (already a scrolling feed). The last question of a round, or a game over, still goes straight to the results.

All modes are picked on the home screen:

- **Stavning (spelling)** in Swedish, English or Spanish. A word is shown with its tricky part missing (`A···TID`) and you pick the right spelling (`L` / `LL`). Hand-made banks in `words.js`: 121 Swedish, 108 English, 85 Spanish words.
- **Glosor (vocabulary)** for English or Spanish. A word in that language is shown with 1–3 letters missing. The Swedish translation shows either after you answer or the whole time as a hint ("Svenska ordet" setting).
- **Flash** (from LinguaFlash). Speed reading: Swedish and the foreign word flash one at a time, with the focus letter kept in one spot. Speed 100–600 words/min, four color styles, Swedish as a small hint above the word, read-aloud (browser voice or ElevenLabs), Pexels photo backgrounds, and extra options (Swedish last, recall pause, sentences in chunks, repeat each pair 10 times, speed up).
- **Flerval (multiple choice)**. A Swedish word, pick the translation of four. Scored like the spelling game (speed bonus, streak multiplier up to ×5).
- **Mix**. Three pairs in Flash, then a multiple-choice question about one of them.
- **Bento**. Find the photo tile with the translation. 100–1,000 points per match (faster is more), −100 for a wrong tile.

**Plugga text** (the third choice on the start screen) is for learning a longer text in Swedish, English or Spanish:

- Add a text by photographing book pages (📷 Ta foto / 🖼️ Välj bilder; each photo is read by OpenAI through `api/study.mjs`) or by pasting it.
- **Webbsida**: paste a link (in the link field, or alone in the text box) and the page's readable text is fetched: `api/webpage.mjs` gets the HTML (public http/https addresses only: every host and redirect is checked against private, local and cloud-metadata addresses; same-site callers only; 3 MB, 12 s), `importers.js` keeps headings, paragraphs and lists and drops menus, footers and reference lists.
- **Välj fil**: PDF (pdf.js 4.10 loaded from jsDelivr on first use), Word `.docx`, OpenDocument `.odt`, PowerPoint `.pptx`, `.txt`, `.md` and `.html`. Office files are read in the browser with a small zip reader, no library. A scanned PDF (page images, no text) goes to the photo reader, first 10 pages. Old `.doc` and `.rtf` get a message to save as `.docx`. Imported text is capped at 60,000 characters, the amount the study endpoint reads. The transcript can be fixed before saving; the language is detected and can be changed.
- Texts are saved on the device (`localStorage` key `spellmaster.texts`) with a bookmark of where you stopped reading.
- **Snabbläs**: words flash one at a time, 2–5 sentences per chunk (default 3) with a 1–3 s pause between chunks. Pick the sentence to start from; pausing shows the whole chunk. Keys: space, + / −, ← / → for previous/next chunk.
- On save, OpenAI makes study material from the text: fact blocks with a check question (**Flöde**), true/false statements (**Svep**: right = sant, left = falskt) and four-option questions (**Flerval**). These reuse the word modes (`scroll.js`, `swipe.js`, `quiz.js`) and keep no records.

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
- `importers.js` (tested in `importers.test.cjs`) + `api/webpage.mjs` (tested in `api/webpage.test.mjs`) – text from web pages and files for Plugga text.
- `texts.js` (logic, tested in `texts.test.cjs`), `textmode.js` (screens), `texts.css` and `api/study.mjs` – Plugga text. The endpoint takes one photo per request (`transcribe`) or a text (`study`).
- `scrollnext.js` – the shared scroll-to-next gesture (`SpellUI.scrollNext(screenId, next)`); screens that use it carry `data-scroll-next`.
- `game.js` – scoring rules. `app.js` – home screen, Stavning/Glosor game, results. `quiz.js`, `flash.js`, `bento.js` – the other modes.

## Run and test

```bash
node SpellMaster/server.cjs   # http://127.0.0.1:4181, includes the /api endpoints
node SpellMaster/game.test.cjs
node SpellMaster/texts.test.cjs
node SpellMaster/api/study.test.mjs
node SpellMaster/importers.test.cjs
node SpellMaster/api/webpage.test.mjs
```

The local server reads `PEXELS_API_KEY`, `ELEVENLABS_API_KEY` and `OPENAI_API_KEY` from the repo's root `.env`.

## Deploy

Vercel project `filiplindstromens-projects/spellmaster`. Git deployments are turned off for it (the repo root builds the whole hub), so deploy from the repo root with:

```bash
node scripts/package-spellmaster.mjs --deploy
```

This copies every file `index.html` loads into `.deploy/spellmaster` and deploys from inside that folder. Don't use `vercel --cwd`: it picks up the repo root's `vercel.json` and the build fails on the DatorConfig functions.

Photos need `PEXELS_API_KEY` and ElevenLabs voice needs `ELEVENLABS_API_KEY` (optional `ELEVENLABS_VOICE_ID`, `_EN`, `_ES`) set as environment variables on the Vercel project. Plugga text needs `OPENAI_API_KEY` (optional `OPENAI_STUDY_MODEL`, default `gpt-4.1-mini`) for photos and questions; pasting and Snabbläs work without it. `api/study` only answers pages on the same site (or localhost), and stops for the day once OpenAI calls have cost `STUDY_DAILY_BUDGET_USD` (default 3; 0 turns photos and questions off). The cost is counted from the token usage OpenAI reports. With Vercel's Upstash Redis integration (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) the count is shared by all server instances; without it each instance counts on its own. Without the keys those features show a message and the rest works.
