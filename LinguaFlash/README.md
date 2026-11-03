# LinguaFlash

An RSVP (Rapid Serial Visual Presentation) speed-reading app for learning
Swedish/English vocabulary. Paste in word or sentence pairs and it flashes
them one at a time — alternating Swedish then English — auto-advancing so
you never touch a "next" button.

## Input format

One pair per line, `svenska - english`:

```
hus - house
bil - car
jag bor i ett hus - I live in a house
```

The **Separator between Swedish and English** field defaults to ` - `
(including spaces). Set it to `-`, `, `, `|`, or another literal separator
to match your input. Spaces matter; the first matching separator splits each
line. This setting is remembered and used by every practice mode. A line can hold a single word or a full
sentence — either way the whole line is treated as one learning unit, so a
5-word sentence stays grouped with its translation instead of being
interleaved with the next pair.

## Color modes

- **Language** — every Swedish focus letter is blue, every English focus
  letter is red.
- **Word** — each pair gets its own random color (shared by both the
  Swedish and English side of that pair).
- **Word (rainbow)** — same idea, but colors step through the rainbow in
  the order the pairs appear, instead of being random.

## Practice options

- **Practice mode** — *Flash* (RSVP) or *Multiple choice* (pick the right English
  for a Swedish prompt).
- **Mixed** — three flash-reading pairs followed by one multiple-choice
  question about a pair just shown. A shorter final batch also gets a question.
  Uses the same reading speed, pause/restart controls, and session timer.
- **Word color** — the Swedish hint above uses the same color as the focus
  letter in the large word.
- **Session length** — full list once, or 1–5 minutes of the same words repeating
  in random order.
- **Swedish hint above** (Flash, toggle in the reader) — shows the Swedish
  word/sentence small above the English word instead of flashing it as its own
  big word, so the English gets the screen time.

## Import from Glosor.eu

Paste a public `https://glosor.eu/ovning/...html` URL into **Import from Glosor.eu**
and click **Fetch words**. Preview the columns, choose which is Swedish, then
click **Use pairs** to replace your text. Swedish is placed on the left and
the separator is set automatically. Select the matching English/Spanish language.

The importer reads Glosor.eu's public `#listOfQuestions` word-list structure.
It preserves sentences, accents, and alternative translations. Private exercises
and other websites are unsupported. It does not execute scripts from the page.

URL fetching runs through `/api/glosor`, a restricted Vercel function in the root
SaaS project. Local `npm run dev` provides the same endpoint through Vite middleware.
Static-only hosting (GitHub Pages) and standalone Capacitor builds need a server
for URL import; manual text entry continues to work there.

## Optional reading exercises

### Spoken translations

**Speak translated words** is off by default. In Flash and Mixed, enable it
before practice or in the floating Learning panel. Browser voice works without
an API key; choose ElevenLabs for generated voice audio. English/Spanish words
or phrase chunks are spoken while displayed. The reader waits for speech to
finish before advancing, so the selected WPM is a minimum display duration
rather than a guaranteed speaking rate. Pause, settings panels, and Exit stop
audio immediately. Repeated ElevenLabs clips are reused within the session.

Set the Vercel Production variable `ELEVENLABS_API_KEY` and redeploy to enable
ElevenLabs. Optional `ELEVENLABS_VOICE_ID` selects a voice; language-specific
`ELEVENLABS_VOICE_ID_EN` / `ELEVENLABS_VOICE_ID_ES` override it. The default voice
is George (`JBFqnCBsd6RMkjVDRZzb`) using `eleven_flash_v2_5` and enforced `en`/`es`.
Keys remain server-side. Local Vite reads server variables from the shell.

### Pexels image backgrounds

Photo searches always use English. Spanish words and sentences are translated
server-side with MyMemory before querying Pexels using `en-US`. English input
is searched directly. Search translations are not returned to the browser or
shown in practice, and the saved vocabulary remains unchanged. Existing saved
photo selections continue to be reused. If translation is unavailable or its
daily quota is reached, image lookup fails safely rather than searching Spanish.

**Pexels image backgrounds** is off by default. Enable it in Reading exercises
to search automatically. The Vercel `/api/pexels` function reads the server-only
`PEXELS_API_KEY` environment variable; visitors never enter or receive the key.

Starting practice searches Pexels using the selected language's word or sentence,
loads one matching image per pair, then starts the reader. Images sit behind
the words at 50% opacity. Both languages, repetitions, and timed rounds keep
the same image. Photo credits link to the photographer's Pexels photo page.

Each pair's selected photo reference is saved in browser storage without an
expiry, so returning to the same words reuses the same image without another
Pexels search. Previously saved image selections are preserved too; searches
with no match are cached for 24 hours. References are
local to this browser and site address; clearing site storage removes them.
You can start
with the images found so far or return to settings. Missing matches, failed
image loads, and API errors fall back to the normal reading background.
Automatic search is approximate, especially for abstract words and sentences.
This feature works in Flash and Mixed modes; multiple-choice questions keep
their existing layout.

### Other reading options

In Flash and Mixed modes, each exercise can be switched on or off before
starting. Settings are remembered in this browser.

Choose **Swedish first** or **Swedish last** to set the flash order in both
Flash and Mixed sessions, including every repetition. Input remains Swedish
on the left of the separator. Recall gaps follow the first language in either
order, with another gap after the second language. Swedish-last turns off the Swedish hint so it does not reveal the answer.

- **Recall gap** adds a blank 0.6-second pause after each language, including
  before the next pair, repetition, or mixed-mode question.
- **Color flash between pairs** switches the brief transition flash on or off,
  independently of the Color BG palette.
- **Phrase chunks** groups up to three words, using punctuation and common
  Swedish/English phrase boundaries. It is a lightweight heuristic.
- **Repeat each pair 10 times** repeats each Swedish/English or Swedish/Spanish
  pair ten times before moving on. Phrase chunks alone controls grouping:
  with it off, sentences remain word-by-word even during repetitions.
- **Faster with each repetition** reduces display time by 10% per repetition,
  resetting for each new pair. Only active when pair repetition is enabled.

Recall and repetition show both languages without the Swedish hint above.
Color BG uses muted dark backgrounds with a brighter focus letter.

The reader's English/Spanish font-size slider sets a preferred size from
24–200px, remembered in this browser. Long words and phrases automatically
shrink to fit the available reading area, including after resizing or rotating
the screen. Swedish text keeps its existing size.

Words and phrases share a fixed horizontal and vertical recognition anchor.
The highlighted letter stays in the same place when switching languages or
between long and short words. Text is fitted symmetrically around that anchor
in both languages. Phrase anchors avoid spaces and punctuation, and word
changes do not slide, zoom, or reposition the reading area.

## Local development

```bash
npm install
npm run dev
```

## Building for the web

```bash
npm run build
```

Output goes to `dist/`.

## Exporting as an iOS project (Capacitor)

This app is set up for [Capacitor](https://capacitorjs.com/), which wraps
the built web app in a real Xcode project.

Adding the `ios/` platform and building it requires **macOS with Xcode and
CocoaPods installed** — that step can't be run from Windows. On a Mac:

```bash
npm install
npm run build
npx cap add ios      # generates the ios/ Xcode project (first time only)
npx cap open ios     # opens it in Xcode to run on a simulator/device
```

After any change to the web app, sync it into the native project with:

```bash
npm run cap:sync
```

`ios/` is currently git-ignored since it's generated output; once you've
run `cap add ios` on a Mac, remove that line from `.gitignore` if you want
to commit the native project (recommended once you start customizing
native settings like the app icon or signing).

## Standalone Vercel deployment

Deploy this app as a separate **linguaflash** project. The existing **saas** Vercel project currently serves BrainDump, so its domain does not include LinguaFlash.

From the repository root in PowerShell:

```powershell
node scripts/package-linguaflash.mjs
npx --yes vercel@latest login
npx --yes vercel@latest --cwd .deploy/linguaflash --prod
```

In the setup prompts, choose your Vercel account/team, create a **new project** named **linguaflash**, and accept the packaged build settings. Do not link it to **saas** or **metaconnect**. Use the production URL printed when deployment finishes, opening `/` rather than `/LinguaFlash/`.

The package includes the React app, shared browser API-key utilities, public assets, and the `/api/glosor` function. It excludes unrelated applications and local environment files. Vercel installs using `npm --prefix LinguaFlash ci`, builds using `npm --prefix LinguaFlash run build`, and serves `LinguaFlash/dist`. No environment variables are required for basic practice or Glosor import; Pexels image search uses the server-only `PEXELS_API_KEY` production variable in Vercel.

This CLI deployment is independent of GitHub auto-deployment. To publish later updates, rerun the packaging command and the same Vercel deploy command. The generated package lives in the ignored `.deploy/linguaflash` directory, which retains the Vercel project link after setup.

## Adaptive interface

Starting practice requests browser fullscreen and opens an edge-to-edge canvas
even when the browser does not support fullscreen. Flash and Mixed start playing
automatically. A floating dock provides Play/Pause, Speed, Learning, Settings,
and Exit. Opening a panel pauses practice. Settings contains font size, colors,
fullscreen, and restart; Learning adjusts recall, chunks, repetition, acceleration,
language order, and color flashes. Changing learning options restarts the sequence.
Exit returns to setup and leaves fullscreen. Escape can also leave browser fullscreen.

The setup screen uses a two-panel layout on iPad and desktop, and stacked cards on phones. It follows the device's light/dark preference, supports browser zoom, includes native keyboard-accessible segmented controls, and respects safe areas and reduced motion. Practice keeps a dark canvas for legible flash words and photo backgrounds; short landscape screens place the controls beside the words.

UI validation: `cd LinguaFlash` then `node scripts/check-ui.mjs`. Run `npm run build` for the production build.

## Bento match

Select **Bento match** under Practice mode, then choose Full list or a 1–5 minute session. Pexels photos load automatically. A Swedish prompt appears above English/Spanish photo tiles. Matching the correct translation replaces just that tile; the others keep their positions. Focus letters use the same ORP calculation and saved color mode as Flash.

Correct matches earn 100–1,000 points. The speed bonus falls linearly from 900 to zero over ten seconds. Incorrect choices cost 100 points (the score never goes below zero), disable that choice for the current question, and remove the question's speed bonus. Pause hides the prompt/choices and stops both clocks. The final screen shows points, accuracy, matches, and average response time.

Full-list sessions match each distinct translation once, shrinking the board when there are no reserve words left. Timed sessions refill and cycle. At least two distinct translations are needed; seven or more pairs provide six tiles plus reserve replacements. Duplicate translations are combined to avoid ambiguous identical answers. Missing photos use a readable gradient tile.
