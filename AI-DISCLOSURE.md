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

- `lib/index.js` — `focus=0|1`, `session` / `panel` / `settings` / `env` targets, per-mode
  window profiles and running records, authenticated entry URL collection via DSH's public
  `webserver/entry-url` event, runtime refresh on every open. Later on 2026-12-21 the `env`
  detached-Environment target was added (own `env:` profile/key, always focused).
- `lib/client.js` — focus shell DOM/CSS, settings view, title-bar "多窗口" button, right-click
  context-menu contributions, session-row hover quick action, sidebar-panel hover action, and
  related locale strings. Later on 2026-12-21, per the maintainer's "L2-based L3" request, it
  gained `installEnvWindow` (panel-only detached Environment shell), `installConversationL2`
  (conversation focus window with `环境` and `⋯` controls, footer diagnostics hidden, native
  tools and tabs operated through their still-mounted buttons), an Environment context-menu
  entry, and the `env` option in `openFocus`.
- `lib/window-main.js` — focus/panel/settings/env anchor arguments, URL-hash handling,
  392×760 detached-Environment window size/position, and auto-hidden menu bars for focus
  windows (`dsh-focus=1`; Alt reveals).
- `lib/window-preload.js` — new file; passes only the session ID, panel/settings/env target and
  title (never the auth token) to the isolated preload; marks html with focus/env attributes.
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
- **L3 detached Environment window (later snapshot, 2026-12-21 ~20:50 +08:00):**
  - A throwaway CDP copy of the real env-window launch URL reached anchor `env:true`,
    `session:<target>`, `data-dsh-multi-window-env` + focus attributes, and after the target
    Session rendered showed `panel:true`, `probe:true`, 10 hidden sibling nodes, `bodyLen` down
    to 344 chars, with only the Environment panel visible (screenshot check; the NodeJS badge
    was then suppressed by an additional env CSS rule).
  - The real host path was exercised end to end: a throwaway focus window clicked its `环境`
    button → `/api/multi-window.open?env=…` spawned a top-level `dsh-window.exe` with
    `--dsh-env=1`, title "… · 环境", own profile `env_session-…`, no parent window. After the
    window was restored (it was found minimized once in the test) it displayed only the
    Environment panel at 572×1133 physical px (≈392×760 CSS px) with no native menu bar.
    Its OS chrome only had the standard title bar (minimize/maximize/close), so it can be
    dragged like any normal top-level window.
  - Right-clicking the Environment panel's blank area in that real env window opened the
    plugin menu item **在独立小窗中打开环境** (screenshot check). Native row menus were not
    overridden in the tested area.
- **L2 conversation focus window (same later snapshot):** inside a throwaway focus window
  after plugin reload, the DOM dump showed only the two injected header buttons visible
  (`环境`, `⋯`), native tab row/toolbar/expand/overflow buttons hidden, the native session
  panel closed (`panel:false`, toggle `aria-expanded=false`) and only in that throwaway
  profile, footer stats and the NodeJS diagnostics launcher hidden (`rect 0,0,0,0`/absent),
  and the `⋯` menu populated with `对话 ✓ / 轨迹 / 统计 / 撤销 / 重做 / 创建快照 /
  快照管理… / 切换模式… · 创造模式 / 在独立小窗中打开环境 / 在完整多窗口中打开 /
  会话操作…`. A screenshot confirmed the clean title row and the styled popup.

**Not exhaustively verified / no automated UI test suite:**

- The actual hover transition and click of the sidebar-panel focus button in the final build
  was not independently captured by the AI at publication time.
- Not every right-click branch (session title-bar `…`, More-menu panel items, settings
  sections, Settings menu item) and not every settings-section focus window was individually
  re-tested in the final snapshot.
- For the L3/L2 snapshot, the throwaway probes verified layout, visibility, the `⋯` menu
  contents and Environment-window creation. They did not click every `⋯` action (undo/redo/
  snapshot/mode/session menu/tab switching) or every Environment row action; those delegate
  to still-mounted native buttons or the original panel, but click-through testing is left
  for the human maintainer. Dragging the env window outside the main window / to another
  display was not physically performed (the window is an unparented top-level BrowserWindow;
  one test launch was observed minimized and restored successfully).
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
