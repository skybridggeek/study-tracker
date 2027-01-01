# Study Tracker

<div align="center">

**A complete, local-first study workspace for Windows and Linux**

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)

</div>

![Study Tracker dashboard](screenshot.png)

## Overview

Study Tracker brings your study day together in one private desktop app: a
built-in study timer and Pomodoro, a weekly planner, a timetable, subject
lists, statistics and a grade calculator. Everything is stored locally on your
computer — no account, no server, no internet needed.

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

- **Dashboard** — pick a subject and run the count-up study timer with
  start/pause/resume/stop, see today's total time, completed sessions, daily
  goal ring and Today's Plan, with one-click subject selection from a planned
  session. Keyboard shortcuts: `Space` starts/pauses/resumes, `Esc` stops.
  Interrupted sessions are offered for recovery after a crash or restart.
- **Pomodoro** — a tomato mascot focus timer with configurable work, short
  break and long break lengths and sessions until a long break, cycle
  progress dots, audible beeps, and automatic logging of completed or skipped
  focus sessions. `Space` runs the timer, `Esc` bails out.
- **Timetable** — keep multiple weekly timetables (Saturday–Thursday), set the
  day start/end and slot size, manage color-coded categories, and click any
  slot to add, edit, move or delete blocks with title, room and notes.
- **Schedule** — a weekly planner with week navigation and today's plan. Add
  planned sessions with subject, day, time, duration and topic, see them on
  the Dashboard, and delete plans when they are no longer needed.
- **Subjects** — add and delete subjects and give each one a custom color
  using the built-in HSV color picker, which flows through timers, plans,
  timetable blocks, stats and grades.
- **Stats** — current day streak, sessions in the last 7 days, a 7-day
  activity chart and total time per subject.
- **Grades** — a grade calculator with multiple years/calculators, Semester 1
  and Semester 2 modules, coefficients, exam weights, TD/TP components and
  grades out of 20. Module, semester and annual averages update live, with a
  10/20 pass threshold.
- **Settings** — daily study goal, Pomodoro configuration, a shortcut
  reference, and JSON backup export/import covering subjects, plans, sessions,
  timetables and grades. Importing a backup from the earlier Windows app is
  supported.
- **Arabic and mixed-language text** — bundles Noto Sans Arabic UI (SIL OFL)
  so Arabic subject names, timetable blocks, plans and notes render cleanly and
  stay connected, and free-text fields follow the text direction automatically.
- **Private by design** — everything is stored locally on your computer.
  There is no account, analytics, cloud sync or network request at runtime.

## Your data

Subjects, sessions, plans, timetables, grades and settings are stored in the
desktop app's local webview storage:

- Linux: `~/.local/share/com.mehdi.study-tracker/`
- Windows: `%APPDATA%\com.mehdi.study-tracker\`

Use **Settings → Export Data** to save a portable JSON backup, and **Import
Data** to restore it on another computer or bring over a backup from the
Windows Electron build. Data from the earlier 0.1.x release of this app is
migrated automatically on first launch.

## Tech Stack

| Area | Technology |
| --- | --- |
| UI | React 19 |
| Language | TypeScript 6 |
| Build tool | Vite 8 |
| Desktop shell | Tauri 2 (Rust) |
| Local persistence | WebView localStorage with a database-style API |
| Styling | CSS and inline theme tokens |
| Development rules | ESLint 10 |
| Package manager | npm |

## Project Structure

```text
study-tracker/
├── public/
│   ├── favicon.svg          # Browser tab icon
│   └── licenses/            # Noto Sans Arabic UI license (SIL OFL)
├── src/
│   ├── assets/              # Bundled Noto Sans Arabic UI font
│   ├── App.tsx              # All 8 sections, modals and application state
│   ├── db.ts                # Local persistence, backup import/export, migrations
│   ├── styles.css           # Base styles, font-face and dark scrollbars
│   └── main.tsx             # React entry point
├── src-tauri/
│   ├── src/main.rs          # Tauri commands for saving/reading backup files
│   ├── capabilities/        # Tauri permissions (dialog)
│   └── tauri.conf.json      # Window, bundle and version configuration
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

Pushing a version tag such as `v0.2.1` runs the Windows release workflow in
GitHub Actions, builds the NSIS installer and attaches
`study-tracker-windows-x64-setup.exe` to that GitHub release. `install.ps1`
is the one-line PowerShell installer that downloads it.

## License

No license has been specified for this repository. Add a license file before
distributing or accepting contributions if you intend to publish the project.
