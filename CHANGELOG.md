# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Fork changes — 2026-12-21 (based on upstream 0.1.0 / local rc4.2)

### Added

- **专注小窗 (focus window)** targets `panel` and `settings` alongside `session`; focus
  windows hide the left sidebar, right sidebar and global navigation and show only the target
  page plus its own slim title bar. Window size and topmost state are unchanged.
- **多窗口 (full multi-window)** buttons in the conversation title bar and at the top-right of
  global panels (`focus=0`); the original complete DSH UI is kept. Focus and full modes use
  separate window profiles and running records.
- Context-menu entry **在专注小窗中打开 (Open in focus window)** for Session rows, the
  Session title-bar `…` menu, sidebar global panels, More-menu panel items, settings sections
  and the Settings menu item, using DSH's `contextMenus` targets where available.
- Hover action in Session rows via the native `sidebar.workspaces.session.row.action` slot.
- Hover action on pinned sidebar global-panel rows (DOM enhancement; hidden in the collapsed
  rail and positioned beside the existing unpin action).
- `lib/window-preload.js` to pass only the target id and title through preload, plus a
  bounded 45-second Session anchoring correction loop and runtime refresh on every open.
- Documentation for the fork (`FORK-NOTES.md`, `AI-DISCLOSURE.md`, rewritten bilingual
  READMEs).

### Changed

- `/api/multi-window.open` accepts `focus=0|1`; omitted `focus` defaults to a focus window
  for backward compatibility with earlier fork clients.
- `connection.authenticatedUrl()` fallback via `webserver/entry-url` for DSH `0.3.0-rc.4`.
- The old standalone legacy Session menu item was replaced by built-in `contextMenus` entries.
- Fork metadata: repository URLs point to `ZJ929-max/dsh-multi-window`; fork modifications
  are released under MPL-2.0; upstream MIT notice is kept in `LICENSE-MIT`.

## 0.1.0 — 2026-11-07

### Added

- **Open in new window** entry in the Session context menu: one native Electron window
  per Session, loading the same DSH frontend with nothing trimmed.
- `GET /api/multi-window.open` raises a window and answers `{url, session, pid, focused}`.
  Choosing a Session whose window is still alive focuses that window instead of
  opening a second one.
- The window title follows the Session's `displayTitle` and is locked against
  later page-title changes.
- Windows stagger their positions automatically, derived from a hash of the
  session id, and are clamped to the screen.
- Window chrome — title bar, menu bar and background — follows DSH's own light/dark
  theme rather than the operating system's.
- One browser profile directory per window, so sign-in state, local storage and
  scroll position stay independent.
- The client anchors a new window to its Session with a bounded correction loop
  (300ms interval, 8s budget; stops after 3s of stability or on the first user
  gesture).
- Runtime bootstrap on first use: the Host's own Electron payload is hard-linked
  into the system temporary directory, falling back to copying where links are
  refused. No network access, no build step, and the package ships no binaries.
- Links opened inside a window are handed to the default system browser.
- `scripts/install.ps1` and `scripts/uninstall.ps1` with profile backup, a
  CLI-first install path and a `package.json` fallback.
- Documentation in Chinese and English.
