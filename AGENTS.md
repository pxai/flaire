# Book Editor - Tauri + CodeMirror 6

## Project Overview

- **Name**: Book Editor
- **Type**: Desktop application for writing and editing books/manuscripts
- **Core functionality**: A distraction-free writing environment with rich text editing powered by CodeMirror 6, wrapped in a native desktop shell via Tauri
- **Target users**: Writers, authors, and content creators who prefer desktop applications

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Tauri (Rust Backend)                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐ │
│  │   Window    │  │    File     │  │    Settings     │ │
│  │  Management │  │   System    │  │    Storage      │ │
│  └─────────────┘  └─────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────┘
                            ↕ IPC
┌─────────────────────────────────────────────────────────┐
│                  Frontend (TypeScript)                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐ │
│  │  CodeMirror │  │    State    │  │      UI         │ │
│  │      6      │  │   Manager   │  │   Components    │ │
│  └─────────────┘  └─────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

## Technology Stack

- **Desktop shell**: Tauri 2.x (Rust backend, WebView frontend)
- **Editor engine**: CodeMirror 6
- **Frontend framework**: Vanilla TypeScript (or minimal framework if needed)
- **Styling**: CSS (no heavy UI frameworks)
- **Build tool**: Vite
- **Package manager**: npm/pnpm

## Core Requirements

### File Operations
- Create new documents
- Open existing documents (.txt, .md)
- Save/Save As functionality
- Recent files list
- Auto-save with configurable interval

### Editor Features
- Plain text and Markdown editing via CodeMirror 6
- Syntax highlighting for Markdown
- Line numbers (optional toggle)
- Word count display
- Find and replace
- Undo/Redo support
- Customizable font family and size
- Dark/Light theme toggle

### Desktop Integration
- Native window controls (minimize, maximize, close)
- Native file dialogs (open, save)
- System menu bar
- Keyboard shortcuts (Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Q, etc.)

### Settings & Preferences
- Theme preference (system/light/dark)
- Font size and family
- Auto-save interval
- Window size and position persistence

## Testing Requirements

### Testing Strategy

**Unit Tests (Vitest)**
- Frontend state management logic
- Utility functions (string manipulation, date formatting)
- CodeMirror extension configuration

**Integration Tests (Vitest + @testing-library)**
- Editor component rendering
- File operations (mocked Tauri APIs)
- Settings persistence flow

**E2E Tests (Playwright)**
- Full document workflow: create → write → save → reopen
- Menu navigation and dialogs
- Window management (minimize, maximize, restore)

### Testing Dependencies
```json
{
  "devDependencies": {
    "vitest": "^1.x",
    "@testing-library/dom": "^10.x",
    "@playwright/test": "^1.x"
  }
}
```

### Test Configuration
- Vitest for unit/integration tests with TypeScript support
- Playwright for E2E tests with Tauri's testing infrastructure
- Mock `@tauri-apps/api` for frontend tests
- CI-friendly: tests run without requiring dev server (Vitest Wagner)

### Coverage Targets
- Frontend logic: 70% minimum coverage
- Critical paths (file save/load): 100% coverage

## Development Workflow

### Branch & Task Requirements
- Each task MUST be implemented in its own feature branch
- Before creating a new branch, run `git pull origin master` to start from the latest code
- Every task branch MUST include corresponding tests (unit, integration, or E2E as appropriate)
- Every task branch MUST be pushed to GitHub before merging
- Before pushing, squash all commits into a single conventional-commit message
- Commit messages should follow conventional commits format
- Pull requests require review before merging (when applicable)

### Task Completion Criteria
- Code implemented and passing all tests
- Squash all commits into a single conventional-commit message, then push the branch
- Branch pushed to remote repository
- Feature branch up to date with main branch (rebase if needed)
- All CI checks pass before merge (branch protection enforces this)
- Dependabot keeps npm and Cargo dependencies updated weekly

## Verification Commands

Run these on every branch before merging to ensure all tests pass:

```bash
# Lint (ESLint)
npm run lint

# TypeScript type checking
npm run typecheck

# Unit & integration tests (Vitest)
npm test

# E2E tests (Playwright — auto-starts dev server)
npm run test:e2e

# Rust backend compilation
cd src-tauri && cargo check && cargo test
```

## Project Structure

```
/
├── docs/                     # SDD Documentation files
├── src/                      # Frontend source
│   ├── ai/                   # AI review: provider detection, clients, prompts, feedback parsing, editor underlines
│   ├── components/           # UI components
│   ├── demo/                 # Online demo (vite --mode demo): in-memory fs as a fake Tauri, sample book "The Lighthouse"
│   ├── editor/               # CodeMirror setup and extensions
│   ├── history/              # Book history: isomorphic-git over Tauri fs, commit service, paragraph/word diff
│   ├── i18n/                 # Interface languages: t()/tn(), locales/*.ts (en is the source), CodeMirror phrases
│   ├── productivity/         # Pomodoro timer, daily writing stats, tree sizing for the Writing Forest
│   ├── languagetool/         # LanguageTool client, paragraph cache, CodeMirror lint extension
│   ├── sounds/               # Background sounds: noise colours, Web Audio voices, the mix and the mixer
│   ├── spellcheck/           # Spelling & grammar: checker, dictionaries, CodeMirror lint extension
│   ├── state/                # State management
│   ├── themes/               # Editor themes (*.json, auto-loaded) + font/background presets
│   ├── utils/                # Utility functions
│   └── tests/                # Unit and integration tests
├── src-tauri/                # Rust backend source
│   ├── src/
│   │   ├── main.rs
│   │   └── lib.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── e2e/                      # Playwright E2E tests
├── package.json
├── vite.config.ts
├── vitest.config.ts
└── AGENTS.md
```

## Tauri Configuration Notes

- Enable devtools for debugging
- Configure CSP appropriately for local file access
- Set proper window defaults (min 800x600)
- Enable system tray (optional future feature)

## Skills

Key technologies and skills for this project:

- **TypeScript 5.x** — Frontend logic and editor integration
- **Rust 1.75+** — Tauri backend, file system operations, window management
- **Tauri 2.x** — Desktop shell with IPC between Rust backend and WebView frontend
- **CodeMirror 6** — Extensible code/text editor with Markdown support
- **Vite 6.x** — Frontend build tool and dev server
- **Vitest** — Unit and integration testing framework
- **Playwright** — End-to-end testing for web UI flows
- **ESLint** — Linting with TypeScript ESLint rules (flat config)
- **CSS** — Styling without heavy UI frameworks

## Release Process

`.github/workflows/release.yml` ("Build & Release") builds installers for Windows
(`.exe`, `.msi`), macOS (universal `.dmg`) and Linux (`.AppImage`, `.deb`):

- **After every merge to `master`**, once CI passes, it rebuilds and replaces the assets of the
  rolling `latest-build` pre-release. The homepage links to these.
- **On a `v*` tag**, it publishes a versioned GitHub Release with the same files:

```bash
# 1. Ensure all tests pass on master
npm run lint && npm run typecheck && npm test && npm run test:e2e

# 2. Tag the release
git tag v0.1.0
git push origin v0.1.0
```

`scripts/collect-artifacts.sh` renames the installers to stable names (for example
`Flaire-macos-universal.dmg`). If you change a name, update `docs/index.html` too;
`e2e/site.test.cjs` fails if the two get out of sync. Installers are not code-signed or
notarized yet.

The project homepage is `docs/index.html` (assets in `docs/assets/`), served via GitHub Pages.
Its translations live in `docs/assets/i18n.js` (elements carry `data-i18n` keys; English stays in the HTML).
`.github/workflows/pages.yml` publishes it on every merge to `master`, together with the online
demo (`npm run build:demo`, served at `/demo/`; try it locally with `npm run dev:demo`).
Set up Pages in the repo settings: Settings → Pages → Source: **GitHub Actions**.

App icons are generated from `src-tauri/icons/source/icon.svg`: render it to a 1024px PNG,
then run `npx tauri icon src-tauri/icons/source/icon-1024.png -o src-tauri/icons`.

## Non-Goals (Out of Scope)

- Rich text formatting (bold, italic, etc.) - plain text/Markdown only
- Cloud sync
- Multiple document tabs (single document view)

## Active Technologies
- TypeScript 5.x (frontend), Rust 1.75+ (Tauri backend) + Tauri 2.x, CodeMirror 6, Vitest, Playwrigh (001-ai-writing-assistant)
- Local file system (documents stored as .txt/.md files) (001-ai-writing-assistant)

## Recent Changes
- 001-ai-writing-assistant: Added TypeScript 5.x (frontend), Rust 1.75+ (Tauri backend) + Tauri 2.x, CodeMirror 6, Vitest, Playwrigh

## Workflow:
  1. Pick a user story from docs/user-stories.md
  2. Create a branch for it
  3. Implement only that story
  4. Open PR referencing the US ID
  5. Merge when complete
