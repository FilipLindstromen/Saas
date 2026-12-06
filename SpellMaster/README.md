# SkrollSkola

Production: https://spellmaster-three.vercel.app/ (formerly Spell Master; the folder, Vercel project and `spellmaster.*` storage keys keep the old name so saved progress stays)

Bite-sized learning for kids and teens, built on the interactions they already use every day: scrolling, swiping and tapping an answer. One small thing at a time — a word, a fact, a question.

**Scroll to the next question.** In Stavning, Glosor, Flerval, Lyssna, Bygg ordet, Skriv and Duell the answered card waits until you scroll it away, like a feed (`scrollnext.js`): drag up on a phone, scroll the wheel or trackpad, press ↓ / space / Enter, or tap the "↓ Scrolla vidare" pill. Nothing scrolls before you answer. Ordna and Säg det scroll too. Modes where scrolling doesn't fit keep their own flow: Story (tap through, like social stories), Svep (the swipe is the answer), Flash (hands-off speed reading), Bento and Memory (tile grids) and Flöde (already a scrolling feed). The last question of a round, or a game over, still goes straight to the results.

**Start screen: what do you want to study?** Three cards: **Språk** (words), **Plugga text** and **Matte** (Gångertabellen). Each opens its own page; keys 1–3 work too.

**Look.** Deep indigo backgrounds, violet as the main colour (buttons, highlights), coral for the logo, Utmaning and wrong answers, yellow for stars and Lär dig, green for right answers.

**Språk** is one page in three steps: 1 the language, 2 your words (the built-in list, a public exercise from Glosor.eu, or your own list typed in, with the mastery ring for that list), 3 the learning style (Lär dig: no points, your own pace; Utmaning: points, lives and records) and then the mode. Play sits at the bottom of the page. The word modes:

- **Stavning (spelling)** in Swedish, English or Spanish. A word is shown with its tricky part missing (`A···TID`) and you pick the right spelling (`L` / `LL`). Hand-made banks in `words.js`: 121 Swedish, 108 English, 85 Spanish words.
- **Glosor (vocabulary)** for English or Spanish. A word in that language is shown with 1–3 letters missing. The Swedish translation shows either after you answer or the whole time as a hint ("Svenska ordet" setting).
- **Flash** (from LinguaFlash). Speed reading: Swedish and the foreign word flash one at a time, with the focus letter kept in one spot. Speed 100–600 words/min, four color styles, Swedish as a small hint above the word, read-aloud (browser voice or ElevenLabs), Pexels photo backgrounds, and extra options (Swedish last, recall pause, sentences in chunks, repeat each pair 10 times, speed up).
- **Flerval (multiple choice)**. A Swedish word, pick the translation of four. Scored like the spelling game (speed bonus, streak multiplier up to ×5).
- **Story** (Lär dig). New words as stories: three word slides (read aloud) that move on by themselves, then a poll "what does X mean?". Tap right for next, left for back, hold to pause.
- **Säg det** (Lär dig). The Swedish word is shown; say the word in the other language. The browser's speech recognition listens in that language and `spokenMatch` accepts small slips, accents and articles ("close" gives one more try). Without speech recognition or microphone access it becomes a self-check: say it, reveal it, mark it right or not.
- **Mix**. Three pairs in Flash, then a multiple-choice question about one of them.
- **Bento**. Find the photo tile with the translation. 100–1,000 points per match (faster is more), −100 for a wrong tile.

**Plugga text** (the second choice on the start screen) is for learning a longer text in Swedish, English or Spanish:

- Add a text by photographing book pages (📷 Ta foto / 🖼️ Välj bilder; each photo is read by OpenAI through `api/study.mjs`) or by pasting it.
- **Webbsida**: paste a link (in the link field, or alone in the text box) and the page's readable text is fetched: `api/webpage.mjs` gets the HTML (public http/https addresses only: every host and redirect is checked against private, local and cloud-metadata addresses; same-site callers only; 3 MB, 12 s), `importers.js` keeps headings, paragraphs and lists and drops menus, footers and reference lists.
- **Välj fil**: PDF (pdf.js 4.10 loaded from jsDelivr on first use), Word `.docx`, OpenDocument `.odt`, PowerPoint `.pptx`, `.txt`, `.md` and `.html`. Office files are read in the browser with a small zip reader, no library. A scanned PDF (page images, no text) goes to the photo reader, first 10 pages. Old `.doc` and `.rtf` get a message to save as `.docx`. Imported text is capped at 60,000 characters, the amount the study endpoint reads. The transcript can be fixed before saving; the language is detected and can be changed.
- Texts are saved on the device (`localStorage` key `spellmaster.texts`) with a bookmark of where you stopped reading.
- **Snabbläs**: words flash one at a time, 2–5 sentences per chunk (default 3) with a 1–3 s pause between chunks. Pick the sentence to start from; pausing shows the whole chunk. Keys: space, + / −, ← / → for previous/next chunk.
- On save, OpenAI makes study material from the text, used by five activities:
  - **Bitar**: bite-sized fact blocks, each with a social-media style **hook** as its headline (the plain title sits under it) and a check question. Reuses `scroll.js`.
  - **Story** (`story.js`): the bites as stories — three slides that move on by themselves (tap right/left, hold to pause), then a poll with the bite's question.
  - **Svep**: true/false statements (right = sant, left = falskt). Reuses `swipe.js`.
  - **Flerval**: four-option questions. Reuses `quiz.js`.
  - **Ordna** (`order.js`): drag the steps of a process or timeline into order (or tap two to swap; Enter + ↑/↓ on a keyboard). Two tries. Texts without a process get "in which order does the text tell it?" tasks made from the bites.
- **Batches that don't repeat** (`texts.js`, tested in `texts.test.cjs`): a long text is split into parts of about 1,100 words and the first batch comes from part 1. Every answer is saved on its item (`study.progress`), and a round takes items not yet answered right first (never seen before missed), then the ones practised longest ago. When 75 % of a kind is answered right, the next batch is made in the background: from the next part, and once every part has had one, from a part again with `avoid` (what the student already has from it) so the questions are new. When a batch brings almost nothing new the text is marked used up and rounds just repeat. Old saves are brought up to date on load.

**Matte: Gångertabellen** (the third choice, `timesmode.js` + `times.js`). Pick tables 1–10 (several at once); a 10 × 10 map lights up each fact you know. A fact counts as known when it is right twice in a row, a miss starts it over, and 3 × 7 and 7 × 3 are one fact. Rounds take missed facts first, then new ones, then the ones practised longest ago. Four ways to practise:

- **Flöde**: scroll through the facts like a feed; each card has the equation as its hook, a dot picture (rows × columns) and a tip (gånger 9 = gånger 10 minus en gång …), with a question every few cards.
- **Svep**: "6 × 8 = 42?" swipe right for sant, left for falskt. False cards show a believable wrong answer (the neighbouring fact, swapped digits, one off).
- **Story**: the facts as stories with a poll.
- **Rutnät**: tap the answer among nine tiles, 60 seconds, 100–1,000 points by speed, −100 for a wrong tile, the answer is shown after two misses. Keys 1–9.

Progress is saved in `localStorage` key `spellmaster.times`.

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
- `times.js` (logic, tested in `times.test.cjs`) and `timesmode.js` (screens) – Matte: Gångertabellen.
- `texts.js` (logic, tested in `texts.test.cjs`), `textmode.js` (screens), `texts.css` and `api/study.mjs` – Plugga text. The endpoint takes one photo per request (`transcribe`) or a text (`study`).
- `story.js` – Story (word lists and text bites). `order.js` – Ordna. `voice.js` – Säg det; the matching of what was heard is `SpellGame.spokenMatch` in `game.js`.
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
