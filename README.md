# Wordhoard

Wordhoard is an app for university students reading in English as an additional language. A student uploads a text they have to read anyway, marks the sentences they had to read twice, works on those sentences, and saves the words and patterns that made them hard.

## Running it

You need Node.js 20.12 or later.

```bash
npm install
```

```bash
npm start
```

Then open http://localhost:3000.

AI help (the reading question, suggestions, unpacking a sentence, checking what the student writes, word explanations) uses the Claude API. Sign in once with `ant auth login`, or copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. Without credentials the app still runs: reading, marking, saving and the built-in sample text work, and the AI features say they are unavailable.

Settings, all optional, in `.env` or the environment:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `HOST` | `127.0.0.1` | Set to `0.0.0.0` to accept connections from other machines |
| `WORDHOARD_MODEL` | `claude-opus-5-5` | Claude model used for AI help |

Run the tests with:

```bash
npm test
```

## What the app does

| Screen | What happens there |
| --- | --- |
| Home | Suggested activity, continue reading, add a text, with the library in a sidebar |
| Add a text | Upload a PDF or text file, or paste. The text is divided into sections at its headings, and long sections into parts of about 850 words |
| Read | Click a sentence to select and mark it. A switch selects words instead: click a word, or drag across a phrase. Suggestions stay hidden until the student has marked or saved something and asks for them |
| Work on a sentence | Find the part that holds the main claim, say the sentence back in your own words and get one thing to check, save what made it hard |
| Word detail | Guess the meaning first, then see it, with collocations, word family, a translation and a spoken version behind expandable rows |
| Practice | A short session built from marked sentences and saved words: say it back, a task written for that sentence, then each word in a sentence of the student's own. Reviews are spaced further apart each time an answer is right |
| Saved | Sentences with their words nested, or a flat list filtered by kind, each word shown in every sentence it appears in. A plain-text summary can be copied or downloaded |

## How it is built

- `server.js` serves the app and exposes one endpoint, `POST /api/ai`. The browser sends a task name and data; the prompts and answer shapes live in `server/tasks.js`, so the API key never reaches the browser.
- `public/` is the app: plain JavaScript modules with no build step. `js/text.js` splits text into sections and sentences, `js/store.js` holds the data and the AI calls, and `js/views/` has one file per screen.
- Texts, marks and saved words are stored in the browser's `localStorage`. There are no accounts and no database.
- `mockups/` holds the original design-canvas mockups the app was built from. They load a runtime that is not in this repository, so they do not render when opened directly.

## Design decisions

- **Sentence first.** The default selection is a sentence. Vocabulary and grammar are reached from the sentence they appear in. Quick word lookup is kept behind a switch.
- **The student goes first.** Guess before the meaning is shown, rewrite before a model is shown, try a fix before the fix is shown.
- **AI suggestions are opt-in.** Nothing is marked in the text until the student has made choices of their own and asks to see suggestions.
- **Little text at once.** Side panels open with the minimum and expand on a click.
- **Plain labels.** Every category has a plain-language gloss (for example, Stance: how sure the writer is).
- **Naming.** "Wordhoard" is the app name only. Inside the app the collection is called "Saved".
- **Layout.** Laptop first. Reading text takes two-thirds of the width and the activity panel one-third. Home has a sidebar; every other screen has a top header.

## Sample content

The app includes one short sample text, "Green roofs and urban heat", with its analysis written in advance so it can be tried without AI help. It was written for the design and is not real student data. The mockups contain further sample texts, counts and feedback of the same kind.
