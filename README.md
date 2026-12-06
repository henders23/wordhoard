# Wordhoard

Wordhoard is an app for university students reading in English as an additional language. A student uploads a text they have to read anyway, marks the sentences they had to read twice, works on those sentences, and saves the words and patterns that made them hard.

This repository currently holds the **design mockups** only. There is no application code yet.

## What is here

`mockups/` contains the source of a Claude design canvas:

| File | Screen |
| --- | --- |
| `Main.dc.html` | 1 · Home: three options (suggested activity, continue reading, new text) with the library in a sidebar |
| `Upload.dc.html` | 2 · Add a text: upload or paste, choose subject and section, data notice |
| `Read.dc.html` | 3 · Read and mark sentences: a click selects a sentence by default; a switch selects words or phrases |
| `ReadCompare.dc.html` | 3b · The same screen in word view with AI suggestions shown |
| `Sentence.dc.html` | 4 · Work on a sentence: unpack it, say it back, save what made it hard |
| `Word.dc.html` | 4b · Word detail: guess first, then meaning, with further detail in expandable rows |
| `Practice.dc.html` | 5 · Practice: sentence tasks first, words practised inside them |
| `Hoard.dc.html` | 6 · Saved: sentences with their words nested, plus a flat list |
| `canvas.json` | The canvas index: frame positions, sizes and titles |

## Viewing the mockups

The `.dc.html` files are design-canvas components. They load a runtime (`./support.js`) that the Claude design canvas provides and that is not in this repository, so **they will not render if opened directly in a browser**. Open them in the design canvas they came from, or treat them as a reference when building the app.

## Design decisions so far

- **Sentence first.** The default selection is a sentence. Vocabulary and grammar are reached from the sentence they appear in. Quick word lookup is kept behind a switch.
- **The student goes first.** Guess before the meaning is shown, rewrite before a model is shown, try a fix before the fix is shown.
- **AI suggestions are opt-in.** Nothing is marked in the text until the student has made choices of their own and asks to see suggestions.
- **Little text at once.** Side panels open with the minimum and expand on a click.
- **Plain labels.** Every category has a plain-language gloss (for example, Stance: how sure the writer is).
- **Naming.** "Wordhoard" is the app name only. Inside the app the collection is called "Saved".
- **Layout.** Laptop first. Reading text takes two-thirds of the width and the activity panel one-third. Home has a sidebar; every other screen has a top header.

## Not decided yet

- Whether tutors or lecturers get a role (setting texts or reading questions, seeing progress). The upload screen currently says texts and saved words are private to the student's account.
- Data policy, the dictionary source for definitions, and the translation feature. These appear as bracketed placeholders in the mockups.
- Integration with university systems (single sign-on, virtual learning environment, reading lists).

## Sample content

The texts, counts, example sentences and AI feedback in the mockups are sample content written for the design. They are not real student data or real model output.
