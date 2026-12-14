# atl-lighting-design

2nd Iteration of Portfolio Website

A bilingual site for ATL Lighting Design, built as static files with Nuxt, with an editor at `/admin`. English is at `/`, Chinese at `/cn/`.

## Setup

You need Node 24.15 or a later 24.x (`.nvmrc`). Java 21 is needed only for the Firebase emulators.

```bash
npm ci
```

This also installs the separate `functions/` package.

```bash
npm run dev
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Static site into `.output/public`, then the functions bundle |
| `npm run preview` | Serves the built site on port 4173 |
| `npm run check` | Everything CI runs: lint, types, tests, build, output checks, browser tests |
| `npm run lint` | ESLint (type-aware), Prettier, and knip for unused files, exports and dependencies |
| `npm run format` | Rewrites files with Prettier |
| `npm run typecheck` | Type checks the site, the tools and the functions |
| `npm run test` | Unit and component tests; fails below 90% line and branch coverage on any logic file |
| `npm run test:e2e` | Browser tests in Chromium and WebKit; build first |
| `npm run check:output` | Blocked domains, broken links and image sizes in the built site |
| `npm run screenshots` | Screenshots of a running preview; `--path /page`, `--to /page` for a transition |

The first browser test run downloads Chromium and WebKit. On Linux, install their system libraries first with `npx playwright install-deps chromium webkit`.

## Firebase emulators

```bash
brew install openjdk@21
```

```bash
npm run build
```

```bash
npx firebase-tools emulators:start --project demo-atl
```

## Layout

| Path | What is there |
|---|---|
| `app/` | Public pages and components |
| `i18n/locales/` | Visible text in English and Chinese |
| `layers/admin/` | The editor. Public code cannot import from it |
| `shared/schema/` | Content rules shared by the site, scripts and functions |
| `content/` | What the editor writes |
| `functions/` | Cloud Functions, with their own `package.json` |
| `build/` | Lint rule and the build guard that keeps editor and Firebase code off public pages |
| `scripts/`, `tests/` | Tools and tests |

The default language is `DEFAULT_LOCALE` in `shared/schema/locales.ts`.

The editor cannot have its own layouts or named middleware, because any public page could use them by name. Editor pages share a frame or a sign-in check through a component.

## Working on a ticket

Read `.claude/CLAUDE.md`. Reviews follow `.claude/REVIEW.md`.
