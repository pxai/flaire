<p align="center">
  <img src="docs/assets/icon-256.png" alt="Flaire logo" width="96" height="96">
</p>

<h1 align="center">Flaire</h1>

<p align="center"><strong>A quiet page for writing your book.</strong></p>

<p align="center">
  <a href="https://github.com/pxai/flaire/actions/workflows/release.yml"><img src="https://github.com/pxai/flaire/actions/workflows/release.yml/badge.svg" alt="Build &amp; Release"></a>
</p>

<p align="center">
  Flaire is a free, open-source desktop editor for novelists and authors. Write in Markdown on an
  ivory page set in a book typeface, keep chapters, characters, plot and places together in one
  project, and revise with an AI editor and a grammar checker that point at the exact words.
</p>

<p align="center">
  <a href="#download"><strong>Download Flaire</strong></a> ·
  <a href="https://pxai.github.io/flaire/demo/"><strong>Try it in your browser</strong></a> ·
  <a href="https://pxai.github.io/flaire/">Homepage</a>
  <br>
  <sub>Free for Windows, macOS and Linux · The online demo opens a sample book and saves nothing</sub>
</p>

<picture>
  <source srcset="docs/assets/screenshot-dark.png" media="(prefers-color-scheme: dark)">
  <img src="docs/assets/screenshot-light.png" alt="Flaire with a book project open: the chapter list on the left, a chapter on an ivory page in the middle, and the AI tools panel on the right.">
</picture>

<p align="center"><sub>A chapter of a book project, with the explorer and the editorial tools open.</sub></p>

## An editor beside the page

Flaire reads your chapter the way an editor would, and points at the exact words. You decide what to change.

### AI editorial review: seven focused passes over your draft

Choose a lens and Flaire sends the chapter to your AI, guided by an editor's handbook for that pass.
The comments come back as underlines in your text and notes beside the page.

- **Story, Character, Immersion, Dialogue, Pacing, Style and Grammar**, each with its own standards
- Every note quotes the passage, explains the problem and suggests a fix. Click a note to jump to the words
- Uses your own account: **Claude**, OpenRouter, OpenAI, Google Gemini, OpenCode Zen, or a local model through **Ollama**
- Knows your book: it reads the project's `SUMMARY.md` when there is one

<picture>
  <source srcset="docs/assets/ai-review-dark.png" media="(prefers-color-scheme: dark)">
  <img src="docs/assets/ai-review-light.png" alt="A chapter with passages underlined in purple. The AI Tools panel shows a Story review: a summary, then notes such as “She was afraid. Tells an emotion the shaking flame already shows”, each with a suggestion.">
</picture>

### Spelling, grammar and style: catch the slips as you write

A built-in checker underlines typos, repeated words and grammar slips with one-click fixes, offline.
For deeper checks, switch on **LanguageTool** and get grammar and style suggestions in more than 30
languages, listed beside the page.

- Red for spelling, amber for grammar, blue for style, each with its fixes
- LanguageTool's free service, your **Premium** account, or your own server
- Character names stay unflagged: add them to the book's dictionary or your own
- Markdown, code and links are left alone, so only your prose is checked
- Built-in spelling in English, Spanish, Basque and Dutch, and menus and messages in English, Spanish, French, German, Italian, Portuguese and Basque
- Basque spelling uses Hunspell with the Xuxen dictionary. LanguageTool has no Basque, so for Basque grammar use the AI Grammar review

<picture>
  <source srcset="docs/assets/grammar-dark.png" media="(prefers-color-scheme: dark)">
  <img src="docs/assets/grammar-light.png" alt="A chapter with spelling, grammar and style problems underlined. The LanguageTool panel lists four problems with their context and suggested fixes.">
</picture>

## Themes: your page, in the colours you like

Write on warm ivory by day and a dark page at night, or bring the colours you already know from
your code editor. Every theme colours the whole window and the formatted text.

- **19 themes**, light and dark: Ivory and Sepia, plus favourites from code editors such as Solarized, Dracula, Nord, Gruvbox, One Dark, Monokai, GitHub, Tokyo Night, Catppuccin and Rosé Pine
- Headings, bold, italics, quotes and links take the theme's own colours, and every theme is checked to keep your text easy to read
- Choose from **View → Themes…**, where each theme shows as a small page, or let Flaire follow your computer's light or dark setting
- Fine-tune it in **Appearance**: page colour, the colour around the page, font and size. Or [add your own theme](src/themes/README.md) with a small JSON file

<picture>
  <source srcset="docs/assets/themes-dark.png" media="(prefers-color-scheme: dark)">
  <img src="docs/assets/themes-light.png" alt="The Themes gallery over a chapter: Follow system, then the light themes, each shown as a small page, and the dark themes below.">
</picture>

## Task board: keep track of what the book still needs

Every book gets a small board of its own, a mini Trello for the scenes to rewrite, the research to
do and the chapters in progress. Open it from **Tools → Tasks…**

- Starts with **Todo, Doing and Done**. Add, rename and reorder columns to fit the way you work
- Rounded cards with a title, a description and a **checklist**, with a progress bar on each card
- Drag cards between columns, or move them from the keyboard with Alt and the arrow keys
- Saved inside the book folder, so the board travels with your book. It takes the colours of your theme

<picture>
  <source srcset="docs/assets/tasks-dark.png" media="(prefers-color-scheme: dark)">
  <img src="docs/assets/tasks-light.png" alt="The task board of the book The Lighthouse with three columns, Todo, Doing and Done, with cards showing a short description and checklist progress.">
</picture>

## Background sounds: rain on the window while you write

Shut out the room with sounds made for writing. Open **Tools → Background Sounds…**, turn on a few
and set each one's volume. They keep playing while you work.

- **16 sounds**: rain, thunderstorm, waves, wind, a stream, birds, crickets, a fireplace, a train and a fan
- White, pink and brown noise, and **binaural beats** for headphones
- Mix them yourself, or start from a ready-made mix such as *Rainy study* or *Night train*
- Made on your computer as they play: nothing to download, works offline, and never the same loop twice

<picture>
  <source srcset="docs/assets/sounds-dark.png" media="(prefers-color-scheme: dark)">
  <img src="docs/assets/sounds-light.png" alt="The Background Sounds mixer over a chapter: Rain and Fireplace are on, each with its volume slider, beside tiles for the other sounds, noise colours, binaural beats and ready-made mixes.">
</picture>

## Everything a manuscript needs

Nothing it doesn't. Flaire keeps the screen calm so the words can take the space.

| | |
|---|---|
| **A page, not a code editor**<br>Your text sits on a centred page in Libre Baskerville at a comfortable size. Line numbers stay hidden unless you want them, and page width is adjustable. | **Book projects**<br>Start a new book with Chapters, Characters, Plot, Locations and an Archive folder, with sample files you can rename and fill in. |
| **Themes and typography**<br>Ivory, sepia and dark, plus well-known themes from code editors such as Dracula, Nord and Solarized. A choice of book fonts and sizes, and custom page colours. | **Files, folders and tabs**<br>Open a folder and move between chapters in the explorer. Add, rename, move and delete files and folders right in the tree, with a confirmation before anything is deleted. Work in several tabs with unsaved changes clearly marked, and let auto-save keep your work safe. |
| **Export your book**<br>Choose the chapters and save the book as a PDF set in book fonts, an EPUB e-book, a Word document, a web page, RTF or Kindle MOBI. | **A task board for each book**<br>Keep track of what the book still needs on a small board with Todo, Doing and Done. Cards have a description and a checklist, and they take your theme's colours. |
| **Background sounds**<br>Mix rain, waves, a fireplace, a train, noise colours and binaural beats, each at its own volume. Made live on your computer, so they work offline. | **Find and replace**<br>Search a chapter with case and whole-word matching, and replace one occurrence or all of them at once. |
| **Plain files, native app**<br>Your book is ordinary Markdown and text files on your own disk. Flaire is a small native app built with Tauri. There is no Flaire account, and your text stays on your computer unless you use AI review or LanguageTool. | |

## Download

Installers are built automatically from the latest code after every change merged on GitHub.

| Platform | Files | Notes |
|---|---|---|
| **Windows** | [Installer (.exe)](https://github.com/pxai/flaire/releases/download/latest-build/Flaire-windows-x64-setup.exe) · [MSI package](https://github.com/pxai/flaire/releases/download/latest-build/Flaire-windows-x64.msi) | Windows 10 or 11, 64-bit. The installer isn't code-signed yet, so SmartScreen may ask you to confirm: choose *More info → Run anyway*. |
| **macOS** | [Disk image (.dmg)](https://github.com/pxai/flaire/releases/download/latest-build/Flaire-macos-universal.dmg) | Apple silicon and Intel. The app isn't notarized yet. After dragging it to Applications, right-click Flaire and choose *Open* the first time. If macOS says it is damaged, run `xattr -cr /Applications/Flaire.app`. |
| **Linux** | [AppImage](https://github.com/pxai/flaire/releases/download/latest-build/Flaire-linux-x86_64.AppImage) · [Debian / Ubuntu (.deb)](https://github.com/pxai/flaire/releases/download/latest-build/Flaire-linux-amd64.deb) | x86_64. For the AppImage, make it executable with `chmod +x Flaire-linux-x86_64.AppImage` and run it. |

[Latest build](https://github.com/pxai/flaire/releases/tag/latest-build) ·
[SHA-256 checksums](https://github.com/pxai/flaire/releases/download/latest-build/SHA256SUMS.txt) ·
[All releases](https://github.com/pxai/flaire/releases)

## Run it locally

### 1. Install the prerequisites

- [Node.js](https://nodejs.org/) 22 or later (npm comes with it)
- [Rust](https://www.rust-lang.org/tools/install) 1.75 or later
- The system libraries Tauri needs on your platform: see the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
  (Xcode Command Line Tools on macOS, the WebView2 runtime and C++ build tools on Windows, WebKitGTK and friends on Linux)

### 2. Get the code and its dependencies

```bash
git clone https://github.com/pxai/flaire.git
cd flaire
npm install
```

### 3. Start the desktop app

```bash
npm run tauri dev
```

This starts the Vite dev server and opens Flaire in a desktop window. Changes to the frontend reload
at once; changes to the Rust code rebuild the app. The first run takes a few minutes while Cargo
compiles the Rust dependencies.

### 4. Or try the browser demo

```bash
npm run dev:demo
```

Then open <http://localhost:1422>. The demo runs without Tauri, with the sample book
“The Lighthouse” kept in memory; nothing is saved.

### 5. Run the checks

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript
npm test              # unit and integration tests (Vitest)
npx playwright install chromium   # once, for the end-to-end tests
npm run test:e2e      # end-to-end tests (Playwright; starts the dev server itself)
cd src-tauri && cargo check && cargo test   # the Rust backend
```

### 6. Build the installers

```bash
npm run tauri build
```

The installers for your platform end up in `src-tauri/target/release/bundle/`.

### Project structure

```
src/              # Frontend (TypeScript)
  ai/             # AI review: providers, prompts, feedback, underlines
  components/     # UI components (menus, explorer, dialogs, task board…)
  demo/           # The online demo: an in-memory disk and the sample book
  editor/         # CodeMirror setup and extensions
  export/         # Export to PDF, EPUB, Word, HTML, RTF and MOBI
  history/        # The book's history (isomorphic-git), diffs and pushing to a remote
  i18n/           # Interface languages
  languagetool/   # LanguageTool client and underlines
  productivity/   # Pomodoro timer and writing stats
  sounds/         # Background sounds, made live with Web Audio
  spellcheck/     # Built-in spelling and grammar checker
  state/          # Application state
  tasks/          # The task board's data
  themes/         # Editor themes — drop a *.json here to add one (see themes/README.md)
  utils/          # Utility functions
  tests/          # Unit and integration tests
src-tauri/        # Tauri backend (Rust)
e2e/              # Playwright end-to-end tests
docs/             # The homepage, served with GitHub Pages
```

## Images to share

Ready-made images with the main features, the site link and an invitation to try Flaire and
send feedback. They are published with the homepage, so they can be linked from anywhere:

| Language | Portrait (4:5, 2160 × 2700) | Wide (16:9, 2400 × 1350) |
|---|---|---|
| English | [flaire-portrait-en.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-en.png) | [flaire-wide-en.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-en.png) |
| Spanish | [flaire-portrait-es.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-es.png) | [flaire-wide-es.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-es.png) |
| French | [flaire-portrait-fr.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-fr.png) | [flaire-wide-fr.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-fr.png) |
| German | [flaire-portrait-de.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-de.png) | [flaire-wide-de.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-de.png) |
| Italian | [flaire-portrait-it.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-it.png) | [flaire-wide-it.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-it.png) |
| Portuguese | [flaire-portrait-pt.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-pt.png) | [flaire-wide-pt.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-pt.png) |
| Basque | [flaire-portrait-eu.png](https://pxai.github.io/flaire/assets/promo/flaire-portrait-eu.png) | [flaire-wide-eu.png](https://pxai.github.io/flaire/assets/promo/flaire-wide-eu.png) |

The files live in `docs/assets/promo/`.

## Support Flaire

Flaire is free and always will be. If it helps you write, you can buy me a coffee:

<a href="https://buymeacoffee.com/pelloxabier"><img src="https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=&slug=pelloxabier&button_colour=5F7FFF&font_colour=ffffff&font_family=Cookie&outline_colour=000000&coffee_colour=FFDD00" alt="Buy me a coffee" height="48"></a>

## License

MIT. See [LICENSE](LICENSE).
