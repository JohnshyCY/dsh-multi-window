# AI disclosure / AI 使用与许可说明

This repository is a modified fork of
[JohnshyCY/dsh-multi-window](https://github.com/JohnshyCY/dsh-multi-window). This file records
who wrote what, what was verified, and how the licenses apply.

## What this repository is

- Upstream: **dsh-multi-window** by JohnshyCY and contributors, MIT licensed.
  Upstream repository: <https://github.com/JohnshyCY/dsh-multi-window>.
- This fork keeps the upstream package name and Windows sidecar design, while adding a
  chrome-free "focus window", panel/settings targets, title-bar entries, right-click entries
  and hover quick-action entries. It is **not** an upstream release and is not affiliated
  with or endorsed by the upstream author or DeepSeek.
- The fork lives at <https://github.com/ZJ929-max/dsh-multi-window>.

## What was generated or modified by AI

The following changes were written by an AI coding agent in a DeepSeek Harness (DSH) session
(`deepseek-flash` model) on **2026-12-21**, working on a local copy of the plugin:

- `lib/index.js` — `focus=0|1`, `session` / `panel` / `settings` targets, per-mode window
  profiles and running records, authenticated entry URL collection via DSH's public
  `webserver/entry-url` event, runtime refresh on every open.
- `lib/client.js` — focus shell DOM/CSS, settings view, title-bar "多窗口" button, right-click
  context-menu contributions, session-row hover quick action, sidebar-panel hover action, and
  related locale strings.
- `lib/window-main.js` — focus/panel/settings anchor arguments and related URL-hash handling.
- `lib/window-preload.js` — new file; passes only the session ID, panel/settings target and
  title (never the auth token) to the isolated preload.
- `README.md`, `README.en.md`, `FORK-NOTES.md`, `AI-DISCLOSURE.md`, and metadata edits in
  `package.json`.
- `CHANGELOG.md` was extended with a fork section.

Not generated in this session (inherited from upstream): `icon.svg`, `scripts/install.ps1`,
`scripts/uninstall.ps1`, `cordis.patch.yml`, and the pre-fork portions of the code and history.

## Human role

The human maintainer (`ZJ929-max`) set the requirements through an iterative conversation,
tested entry points in their own DSH desktop profile, gave feedback, chose the licenses, and
approved publishing this fork. The AI wrote the code, ran syntax/HMR checks, took screenshots
for a subset of the UI, and reported results.

## Verification status

Environment: Windows desktop DSH `0.3.0-rc.4` on 2026-12-21.

Confirmed during development:

- `node --check` passes for `lib/client.js`, `lib/index.js`, `lib/window-main.js`,
  `lib/window-preload.js`.
- The plugin bundle was hot-reloaded repeatedly with no reported warnings or crashes; the DSH
  main window remained responsive.
- The conversation title bar displays the restored **多窗口** button (screenshot check).
- A session-row hover focus button was inspected in a forced-visibility screenshot; the
  maintainer confirmed the session-row hover entry ("有的,我还要").
- Sidebar panel hover icons appeared on all four pinned rows (Plugins, Scheduled tasks, Code
  review, Snapshots) in a forced-visibility debug screenshot; the debug rule was removed
  afterwards and the rest-state screenshot showed no always-visible buttons.

**Not exhaustively verified / no automated UI test suite:**

- The actual hover transition and click of the sidebar-panel focus button in the final build
  was not independently captured by the AI at publication time.
- Not every right-click branch (session title-bar `…`, More-menu panel items, settings
  sections, Settings menu item) and not every settings-section focus window was individually
  re-tested in the final snapshot.
- No test was run on macOS/Linux or DSH versions other than `0.3.0-rc.4`.
- The fork depends on DSH internal UI details (slots, DOM structure, CSS variables and event
  names) that can change between DSH releases. Treat it as an experimental local fork, not a
  stability guarantee.

## License of the AI-generated changes

- Upstream code is **MIT**; its original notice is preserved verbatim in
  [`LICENSE-MIT`](./LICENSE-MIT) and remains effective for upstream code.
- The maintainer releases the fork's modifications and additions under **MPL-2.0**; the full
  text is in [`LICENSE`](./LICENSE). MIT permits sublicensing and distribution of derivative
  works, so this combination keeps the upstream notice while offering the new changes under
  MPL-2.0.
- Under the laws of the jurisdictions where this work was produced, purely AI-generated text
  may not attract copyright. The MPL-2.0 license is offered by the human maintainer as the
  terms under which they intend the fork's changes to be used. No warranty or indemnity is
  provided by the AI or the upstream author; MPL-2.0 disclaims warranties.

## Contributions

Please state AI assistance in commits or pull requests when applicable. A trailer such as
`Assisted-by: DeepSeek Harness <model>` is welcome.
