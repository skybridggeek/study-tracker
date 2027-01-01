# Study Tracker

<div align="center">

**A calm, local-first study timer and session log for Windows and Linux**

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)

</div>

![Study Tracker dashboard](screenshot.png)

## Overview

Study Tracker helps you focus on one study session at a time and see where
your hours go. Pick a subject, start a stopwatch or Pomodoro-style timer, and
Study Tracker keeps a private log of every session on your computer. The
dashboard shows your daily goal, current streak, weekly activity and subject
breakdown — no account, no server, no internet needed.

## Install on Windows

Open PowerShell and run:

```powershell
irm https://raw.githubusercontent.com/skybridggeek/study-tracker/main/install.ps1 | iex
```

That downloads the ready-made installer from the latest release and installs
Study Tracker for your user. Nothing needs to be cloned or built, and no
developer tools are required.

Prefer to download the installer yourself? Grab
`study-tracker-windows-x64-setup.exe` from the
[latest release](https://github.com/skybridggeek/study-tracker/releases/latest).

## Install on Linux

From a checkout:

```bash
./install.sh
```

Or directly:

```bash
curl -fsSL https://raw.githubusercontent.com/skybridggeek/study-tracker/main/install.sh | bash
```

The installer builds the Tauri desktop app, puts it in
`~/.local/bin/study-tracker`, and adds the launcher entry and icon. It needs
Node.js, Rust, and the Tauri Linux dependencies; if anything is missing it
prints the package names for Arch and Debian/Ubuntu. Remove it later with
`./install.sh --uninstall`.

## Features

- **Dashboard** — today's progress ring, daily goal, current streak, weekly
  activity chart, subject breakdown and recent sessions.
- **Focus timer** — count-up stopwatch or a Pomodoro countdown (15 / 25 / 50
  minutes), with pause, resume, reset, session notes and a gentle chime when
  time is up. The timer keeps running while you visit other pages and across
  restarts.
- **Subjects** — organize courses or topics with a color and an optional weekly
  hour goal; see weekly progress and total time per subject.
- **History** — every session grouped by day, filterable by subject, with
  manual logging for study you did away from the timer.
- **Settings** — light, dark or system theme, adjustable daily study goal,
  JSON backup export/import and a full data reset.
- **Private by design** — everything is stored locally on your computer. There
  is no account, analytics, cloud sync or network request at runtime.

## Your data

Subjects, sessions and settings live in local app storage for the desktop app:

- Linux: `~/.local/share/com.mehdi.study-tracker/`
- Windows: `%APPDATA%\com.mehdi.study-tracker\`

Use **Settings → Export backup** to save a portable JSON copy, and **Import
backup** to restore it on another computer.

## Tech Stack

| Area | Technology |
| --- | --- |
| UI | React 19 |
| Language | TypeScript 6 |
| Build tool | Vite 8 |
| Desktop shell | Tauri 2 (Rust) |
| Styling | CSS |
| Development rules | ESLint 10 |
| Package manager | npm |

## Project Structure

```text
study-tracker/
├── public/
│   └── favicon.svg          # Browser tab icon
├── src/
│   ├── components/
│   │   └── Icon.tsx         # Inline SVG icon set
│   ├── views/
│   │   ├── Dashboard.tsx    # Daily overview, chart, recent sessions
│   │   ├── Focus.tsx        # Stopwatch / Pomodoro timer
│   │   ├── Subjects.tsx     # Subject management and weekly goals
│   │   ├── History.tsx      # Session log and manual entry
│   │   └── Settings.tsx     # Theme, daily goal, backup/restore
│   ├── App.tsx              # App shell, navigation and state
│   ├── lib.ts               # Date, duration and statistics helpers
│   ├── storage.ts           # Local persistence and backup validation
│   ├── styles.css           # Design tokens, layout and themes
│   ├── types.ts             # Shared data types
│   └── main.tsx             # React entry point
├── src-tauri/               # Tauri desktop shell (Rust)
├── install.sh               # Build and install the Linux desktop app
├── install.ps1              # Download and install the Windows app
├── screenshot.png           # Dashboard preview
└── package.json             # Dependencies and npm scripts
```

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) 20.19+ or 22.12+
- npm, included with Node.js
- For the desktop shell: Rust and the
  [Tauri prerequisites](https://tauri.app/start/prerequisites/) (on Arch:
  `base-devel cmake nodejs npm rust pkgconf webkit2gtk-4.1 gtk3 librsvg`)

### Getting started

1. Clone the repository:

   ```bash
   git clone https://github.com/skybridggeek/study-tracker.git
   cd study-tracker
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Run the web version:

   ```bash
   npm run dev
   ```

   Or run the desktop app in development:

   ```bash
   npm run tauri -- dev
   ```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server with HMR |
| `npm run build` | Type-check the app and build the web version in `dist/` |
| `npm run lint` | Run ESLint across the project |
| `npm run preview` | Serve the production web build locally |
| `npm run tauri -- dev` | Run the Tauri desktop app in development |
| `npm run tauri -- build --no-bundle` | Build just the desktop release binary |
| `npm run tauri -- build --bundles nsis` | Build the Windows NSIS installer |
| `npm run tauri -- build` | Build installers for the current platform |

Before submitting a change, run:

```bash
npm run lint
npm run build
```

## Releases

Pushing a version tag such as `v0.1.0` runs the Windows release workflow in
GitHub Actions, builds the NSIS installer and attaches
`study-tracker-windows-x64-setup.exe` to that GitHub release. `install.ps1`
is the one-line PowerShell installer that downloads it.

## License

No license has been specified for this repository. Add a license file before
distributing or accepting contributions if you intend to publish the project.
