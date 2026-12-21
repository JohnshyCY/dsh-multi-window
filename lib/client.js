window.__ModuleLoader__.load({
  id: "dsh-multi-window",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    let react = require("react");
    let react_jsx_runtime = require("react/jsx-runtime");
    let primitives = require("@deepseek-ai/dsh-client-ui-primitives");
    /** Dictionary namespace owned by this plugin. */
    const NS = "multi-window";
    /** The Chinese dictionary is the key-set source of truth; English mirrors it. */
    const zh = {
      "menu.openInWindow": "在独立窗口中打开",
      "menu.openInFocus": "在专注小窗中打开",
      "focus.button": "多窗口",
      "focus.focusButton": "专注小窗",
      "focus.close": "关闭",
      "toast.openFailed": "无法打开专注小窗，请稍后再试",
      "toast.focusFailed": "找不到要打开的页面，请关闭后重试"
    };
    const en = {
      "menu.openInWindow": "Open in new window",
      "menu.openInFocus": "Open in focus window",
      "focus.button": "New window",
      "focus.focusButton": "Focus window",
      "focus.close": "Close",
      "toast.openFailed": "Could not open the focus window. Try again.",
      "toast.focusFailed": "Could not find that page. Close the window and try again."
    };
    /** Exact Fetch route the Node half serves to raise one window. */
    const OPEN_ROUTE = "/api/multi-window.open";
    /** URL hash key carrying the Session a window was opened for. */
    const ANCHOR_KEY = "dsh-window";
    /** How long one window keeps correcting a selection its own boot navigation overwrote. */
    const CORRECT_DEADLINE_MS = 45e3;
    /** Spacing between those corrections. */
    const CORRECT_INTERVAL_MS = 300;
    /** How long the target Session may take to surface in the Session list after boot. */
    const TARGET_WAIT_MS = 45e3;
    /**
     * How long the anchored Session must stay selected before correcting stops.
     *
     * Boot restore awaits Workspace initialization and Session connection, so its
     * overwrite can land well after this window's first switch; stopping at the
     * first match would hand the window straight back to it.
     */
    const CORRECT_HOLD_MS = 10e3;
    /** Current failure notice, or null when the last gesture succeeded or was dismissed. */
    let failure = null;
    let failureSeq = 0;
    const failureListeners = new Set();
    function publishFailure(notice) {
      failure = notice;
      for (const listener of failureListeners) listener();
    }
    function subscribeFailure(listener) {
      failureListeners.add(listener);
      return () => {
        failureListeners.delete(listener);
      };
    }
    function readFailure() {
      return failure;
    }
    /**
     * Show one failed window gesture above the whole shell.
     *
     * The Workspace notice channel renders only the notice kinds its own plugin
     * declares, so a kind owned by this plugin would be dropped without a
     * recipe — the banner is therefore owned here, as the other per-control
     * failure banners in this app are.
     */
    function FailureToast() {
      const notice = react.useSyncExternalStore(subscribeFailure, readFailure);
      if (notice === null) return null;
      return react_jsx_runtime.jsx(primitives.Toast, {
        text: notice.text,
        icon: react_jsx_runtime.jsx(primitives.IconWarningOutlineRegular, {}),
        holdMs: 6e3,
        onDone: () => publishFailure(null)
      }, notice.seq);
    }
    /** Where this window points, or an all-empty record for a plain window. */
    function readAnchor() {
      // rc.4's authentication redirect may drop the URL hash before the client
      // boots. The window preload exposes the original anchor captured from the
      // launching URL; keep the hash fallback for older hosts and plain windows.
      const preloadAnchor = globalThis.dshMultiWindowAnchor;
      if (preloadAnchor !== null && typeof preloadAnchor === "object") {
        const text = (key) => typeof preloadAnchor[key] === "string" ? preloadAnchor[key] : "";
        return {
          session: text("session"),
          panel: text("panel"),
          settings: text("settings"),
          title: text("title"),
          focus: preloadAnchor.focus === true
        };
      }
      const hash = new URLSearchParams(location.hash.slice(1));
      return {
        session: hash.get(ANCHOR_KEY) ?? "",
        panel: hash.get("dsh-panel") ?? "",
        settings: hash.get("dsh-settings") ?? "",
        title: hash.get("title") ?? "",
        focus: hash.get("dsh-focus") === "1"
      };
    }
    /** Resolve a slot entry's label (string or thunk) without letting it throw. */
    function resolveSlotLabel(label) {
      try {
        const value = typeof label === "function" ? label() : label;
        return typeof value === "string" ? value.trim() : "";
      } catch {
        return "";
      }
    }
    function slotEntryOptions(entry) {
      return entry && entry.options ? entry.options : entry;
    }
    /** id -> label for one list slot; also label -> id by caller. */
    function slotChoices(ctx, slotName) {
      const rows = [];
      try {
        for (const entry of ctx.slots.entries(slotName) ?? []) {
          const options = slotEntryOptions(entry);
          const id = typeof options?.id === "string" ? options.id : "";
          const label = resolveSlotLabel(options?.label);
          if (id !== "" && label !== "") rows.push({ id, label });
        }
      } catch {}
      return rows;
    }
    function panelLabel(ctx, panelId) {
      const hit = slotChoices(ctx, "sidebar.panellist").find((row) => row.id === panelId);
      return hit?.label ?? panelId;
    }
    /**
     * Select the anchored Session, and keep it selected while this window boots.
     *
     * The main view retains Sessions and retaining an id the list has not pulled
     * yet throws, so the first `ready` snapshot holding the id is the first legal
     * moment to navigate. An id the Host never lists — the Session was deleted
     * while the window loaded — is dropped without a dialog.
     *
     * Selecting once is not enough. A window raised by the row action carries no
     * stored selection, so boot navigation restores a default Workspace Session
     * *after* this window's first switch and overwrites it; the correction
     * therefore repeats while the anchored id is not selected. It stops as soon
     * as the target has held for CORRECT_HOLD_MS, on the first real user gesture
     * — a deliberate switch must never be taken back — and at
     * CORRECT_DEADLINE_MS regardless, so a window that can never hold the target
     * gives up quietly instead of fighting forever.
     */
    function followAnchor(ctx, sessionId) {
      const sessions = ctx.get("sessions");
      const workspace = ctx.get("uiWorkspace");
      console.info(`multi-window: waiting for anchored session ${sessionId}`);
      /** When this window began waiting; bounds both list discovery and corrections. */
      const waitStartedAt = Date.now();
      let unsubList;
      let unsubSelection;
      let timer;
      let done = false;
      /** The list has surfaced the id, so switching to it is legal now. */
      let armed = false;
      /** When the anchored id last became the selection, if it currently is. */
      let stableSince;
      let startedAt = 0;
      let running = false;
      /** Only a gesture after the first successful anchor may stop the corrections. */
      let yieldAttached = false;
      const release = () => {
        if (timer !== void 0) clearTimeout(timer);
        timer = void 0;
        unsubList?.();
        unsubList = void 0;
        unsubSelection?.();
        unsubSelection = void 0;
      };
      const yieldToReader = () => {
        finish();
      };
      const detachYield = () => {
        if (!yieldAttached || typeof document === "undefined") return;
        yieldAttached = false;
        document.removeEventListener("pointerdown", yieldToReader, { capture: true });
        document.removeEventListener("keydown", yieldToReader, { capture: true });
      };
      const attachYield = () => {
        if (yieldAttached || typeof document === "undefined") return;
        yieldAttached = true;
        document.addEventListener("pointerdown", yieldToReader, { capture: true, once: true });
        document.addEventListener("keydown", yieldToReader, { capture: true, once: true });
      };
      const finish = () => {
        if (done) return;
        done = true;
        detachYield();
        release();
      };
      const schedule = () => {
        if (done) return;
        if (timer !== void 0) clearTimeout(timer);
        timer = setTimeout(step, CORRECT_INTERVAL_MS);
      };
      const selected = () => workspace.selection.getSnapshot().sessionId === sessionId;
      const step = () => {
        if (done || running || !armed) return;
        running = true;
        try {
          const now = Date.now();
          if (selected()) {
            // The anchor has landed at least once. From now on a pointerdown or
            // keydown is the reader choosing something else; do not fight it.
            attachYield();
            if (stableSince === void 0) stableSince = now;
            // A match that has held long enough is settled; the deadline also
            // ends it, so a window never corrects for longer than its budget.
            if (now - stableSince >= CORRECT_HOLD_MS || now - startedAt >= CORRECT_DEADLINE_MS) {
              finish();
              return;
            }
          } else {
            stableSince = void 0;
            if (now - startedAt >= CORRECT_DEADLINE_MS) {
              console.warn(`multi-window: could not hold session ${sessionId} selected`);
              finish();
              return;
            }
            workspace.openSession(sessionId);
          }
        } catch (error) {
          console.warn(`multi-window: cannot open session ${sessionId}`, error);
          finish();
          return;
        } finally {
          running = false;
        }
        schedule();
      };
      const arm = () => {
        if (done || armed) return;
        const list = sessions.list.getSnapshot();
        if (list.phase !== "ready") return;
        if (list.byId[sessionId] === void 0) {
          // A just-created Session can be absent from the first ready list
          // snapshot. Keep listening for it instead of giving up immediately.
          if (Date.now() - waitStartedAt < TARGET_WAIT_MS) return;
          console.warn(`multi-window: unknown session ${sessionId}`);
          finish();
          return;
        }
        armed = true;
        startedAt = Date.now();
        // The list gate is done; from here the selection is what has to be watched.
        unsubList?.();
        unsubList = void 0;
        step();
      };
      // A boot overwrite is one `selection.set`, so react to it instead of waiting
      // for the next tick; `running` keeps the switch made from inside `step` from
      // re-entering it.
      unsubSelection = workspace.selection.subscribe(() => {
        if (armed && !selected()) step();
      });
      unsubList = sessions.list.subscribe(arm);
      // A store may call back before handing back its disposer, in which case the
      // release inside `arm` ran too early; this settles the subscription either way.
      if (armed) {
        unsubList();
        unsubList = void 0;
      }
      arm();
      return () => {
        finish();
        detachYield();
      };
    }
    const FOCUS_STYLE_ID = "dsh-multi-window-focus-style";
    const FOCUS_CSS = `
html[data-dsh-multi-window-focus] body { overflow-x: hidden; }
html[data-dsh-multi-window-focus] [data-sidebar-right-panel] { display: none !important; }
[data-dsh-mw-focus-frame] { grid-template-columns: 0px minmax(0, 1fr) 0px !important; }
[data-dsh-mw-focus-hidden] { display: none !important; }
.dsh-mw-focus-button { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.28)); border-radius: 8px; background: var(--dsw-alias-bg-base, transparent); color: var(--dsw-alias-label-secondary, inherit); font: inherit; font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap; }
.dsh-mw-focus-button:hover { background: var(--dsw-alias-bg-hover, rgba(127,127,127,.12)); }
.dsh-mw-focus-button:focus-visible { outline: 2px solid var(--dsw-alias-focus, #4d6bfe); outline-offset: 1px; }
.dsh-mw-focus-actions { display: inline-flex; align-items: center; gap: 6px; }
.dsh-mw-panel-focus-actions { position: fixed; top: 12px; right: 16px; z-index: 40; }
.dsh-mw-focus-settings { position: fixed; inset: 0; z-index: 2147480000; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, inherit); pointer-events: auto; }
.dsh-mw-focus-settings-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 44px; padding: 0 16px; border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25)); font-weight: 600; flex: none; }
.dsh-mw-focus-settings-title { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-mw-focus-settings-body { flex: 1; min-height: 0; overflow: auto; }
.dsh-mw-focus-settings-close { border: 0; background: transparent; color: inherit; cursor: pointer; font: inherit; padding: 4px 8px; border-radius: 6px; opacity: .75; }
.dsh-mw-focus-settings-close:hover { opacity: 1; background: var(--dsw-alias-bg-hover, rgba(127,127,127,.12)); }
.dsh-mw-session-focus-action { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; margin: -4px; border: none; border-radius: var(--dsw-radius-xs, 6px); padding: 0; background: transparent; cursor: pointer; color: var(--dsw-alias-label-tertiary, inherit); }
.dsh-mw-session-focus-action > svg { width: 14px; height: 14px; }
.dsh-mw-session-focus-action:focus-visible { outline-offset: -2px; }
@media (hover: hover) { .dsh-mw-session-focus-action:hover { color: var(--dsw-alias-label-primary, inherit); } }
[data-dsh-mw-panel-entry]:not([data-dsh-mw-panel-rail]) [data-dsh-mw-panel-row] { padding-right: 38px !important; }
[data-dsh-mw-panel-entry="with-unpin"]:not([data-dsh-mw-panel-rail]) [data-dsh-mw-panel-row] { padding-right: 66px !important; }
.dsh-mw-panel-focus-action { position: absolute; top: 2px; right: 0; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-caption, inherit); cursor: pointer; opacity: 0; pointer-events: none; }
[data-dsh-mw-panel-entry="with-unpin"] .dsh-mw-panel-focus-action { right: 28px; }
[data-dsh-mw-panel-entry]:not([data-dsh-mw-panel-rail]):hover > .dsh-mw-panel-focus-action,
[data-dsh-mw-panel-entry]:not([data-dsh-mw-panel-rail]):has(:focus-visible) > .dsh-mw-panel-focus-action { opacity: 1; pointer-events: auto; }
.dsh-mw-panel-focus-action:hover { color: var(--dsw-alias-label-primary, inherit); }
.dsh-mw-panel-focus-action:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe)); outline-offset: -2px; }
.dsh-mw-panel-focus-action > svg { width: 14px; height: 14px; display: block; }
`;
    function ensureFocusStyles() {
      // Each plugin lifetime owns its own style element, so a hot reload cannot
      // leave a new instance without CSS when the old cleanup removes its node.
      const style = document.createElement("style");
      style.setAttribute("data-dsh-multi-window-style", FOCUS_STYLE_ID);
      style.textContent = FOCUS_CSS;
      document.head.appendChild(style);
      return () => style.remove();
    }
    /**
     * Leave only the central page plus the overlay layer of the app frame.
     *
     * The app's frame is a stable data hook (`[data-shell-overlay]`'s parent).
     * Sidebar, right column, bottom row and drag handles are direct children;
     * the centre column is the remaining child that holds the active page.
     * We tag rather than restyle nodes so React may rerender contents freely.
     */
    function installFocusShell(anchor) {
      const html = document.documentElement;
      html.setAttribute("data-dsh-multi-window-focus", "");
      console.info(`multi-window: focus shell (${anchor.panel !== "" ? "panel:" + anchor.panel : anchor.settings !== "" ? "settings:" + anchor.settings : "session:" + anchor.session})`);
      let frame = null;
      let observer = null;
      let raf = 0;
      let interval = 0;
      let resizeHandler = null;
      const apply = () => {
        const overlay = document.querySelector("[data-shell-overlay]");
        const next = overlay instanceof Element ? overlay.parentElement : null;
        if (next === null) return;
        if (next !== frame) {
          if (frame !== null) {
            frame.removeAttribute("data-dsh-mw-focus-frame");
            for (const child of frame.children) child.removeAttribute("data-dsh-mw-focus-hidden");
            observer?.disconnect();
            observer = null;
            if (resizeHandler !== null) window.removeEventListener("resize", resizeHandler);
            resizeHandler = null;
          }
          frame = next;
          frame.setAttribute("data-dsh-mw-focus-frame", "");
          observer = new MutationObserver(schedule);
          observer.observe(frame, { childList: true });
          resizeHandler = schedule;
          window.addEventListener("resize", resizeHandler);
        }
        const children = [...frame.children];
        const overlayChild = children.find((el) => el === overlay || el.contains(overlay)) ?? overlay;
        const candidates = [];
        for (const child of children) {
          if (child === overlayChild) continue;
          if (child.matches("[data-rightbar-col], [data-shell-bottom], [data-shell-leading], [data-sidebar-mask], [data-side]")) continue;
          if (child.querySelector("[data-sidebar-scrollport]")) continue;
          candidates.push(child);
        }
        let center = candidates.find((el) => el.querySelector("[data-global-panel], [data-conversation-header-corner], [data-conversation-tabs]"));
        if (center === undefined && candidates.length > 0) {
          center = candidates.reduce((best, el) => el.getBoundingClientRect().width > best.getBoundingClientRect().width ? el : best, candidates[0]);
        }
        for (const child of children) {
          if (child === overlayChild || child === center) child.removeAttribute("data-dsh-mw-focus-hidden");
          else child.setAttribute("data-dsh-mw-focus-hidden", "");
        }
      };
      const schedule = () => {
        if (raf !== 0) return;
        raf = requestAnimationFrame(() => { raf = 0; apply(); });
      };
      schedule();
      interval = setInterval(schedule, 700);
      return () => {
        clearInterval(interval);
        if (raf !== 0) cancelAnimationFrame(raf);
        observer?.disconnect();
        if (resizeHandler !== null) window.removeEventListener("resize", resizeHandler);
        if (frame !== null) {
          frame.removeAttribute("data-dsh-mw-focus-frame");
          for (const child of frame.children) child.removeAttribute("data-dsh-mw-focus-hidden");
        }
        html.removeAttribute("data-dsh-multi-window-focus");
      };
    }
    /** Keep a panel-targeted focus window on its requested main panel. */
    function followPanel(ctx, panelId, t) {
      const layout = ctx.get("layout");
      console.info(`multi-window: selecting focused panel ${panelId}`);
      let done = false;
      let timer = 0;
      let stableSince = 0;
      let startedAt = Date.now();
      let warned = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer !== 0) clearTimeout(timer);
        timer = 0;
      };
      const tick = () => {
        if (done) return;
        try {
          const active = layout.panelInfo.getSnapshot().activePanelId;
          if (active === panelId) {
            if (stableSince === 0) stableSince = Date.now();
            if (Date.now() - stableSince >= 10000) {
              console.info(`multi-window: focused panel ${panelId} selected`);
              finish();
              return;
            }
          } else {
            stableSince = 0;
            layout.selectPanel(panelId);
          }
        } catch (error) {
          if (!warned) {
            warned = true;
            console.warn(`multi-window: panel ${panelId} is not registered yet`, error);
          }
        }
        if (Date.now() - startedAt >= 45000) {
          console.warn(`multi-window: could not select focused panel ${panelId}`);
          publishFailure({ text: t("toast.focusFailed"), seq: ++failureSeq });
          finish();
          return;
        }
        timer = setTimeout(tick, 300);
      };
      timer = setTimeout(tick, 300);
      return finish;
    }
    /**
     * Plain-DOM launcher for the non-Session main panels.
     *
     * Global panels do not share a titlebar slot, and reading panel state from
     * the slot hook proved unreliable in the overlay seat; the same observable
     * (`ctx.layout.panelInfo`) plus the active sidebar row gives a direct,
     * framework-independent answer.
     */
    function installPanelFocusLauncher(ctx, t, openFocus) {
      const actions = document.createElement("div");
      actions.className = "dsh-mw-focus-actions dsh-mw-panel-focus-actions";
      actions.style.display = "none";
      const makeButton = (label, title, onClick) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dsh-mw-focus-button";
        button.setAttribute("aria-label", title);
        button.title = title;
        button.textContent = label;
        button.addEventListener("click", onClick);
        return button;
      };
      let currentId = null;
      const onClickFocus = () => {
        if (currentId !== null) void openFocus({ kind: "panel", id: currentId, title: panelLabel(ctx, currentId) }, { full: true });
      };
      const focusButtonEl = makeButton(t("focus.button"), t("menu.openInWindow"), onClickFocus);
      actions.append(focusButtonEl);
      document.body.appendChild(actions);
      const activeFromDom = () => {
        const active = document.querySelector("nav button[aria-current='page'][aria-label]");
        if (active === null) return null;
        const label = (active.getAttribute("aria-label") || "").trim();
        const hit = slotChoices(ctx, "sidebar.panellist").find((row) => row.label === label);
        return hit !== undefined ? hit.id : null;
      };
      const sync = () => {
        let id = activeFromDom();
        if (id === null) {
          try {
            const fromStore = ctx.get("layout").panelInfo.getSnapshot().activePanelId;
            id = typeof fromStore === "string" ? fromStore : null;
          } catch {}
        }
        currentId = id;
        actions.style.display = id === null ? "none" : "inline-flex";
      };
      let unsub = null;
      try { unsub = ctx.get("layout").panelInfo.subscribe(sync); } catch {}
      const timer = setInterval(sync, 350);
      // A click on a sidebar row changes the panel in the next React commit;
      // re-check just after it lands, so the launcher never lags behind the page.
      const syncSoon = () => { setTimeout(sync, 0); requestAnimationFrame(sync); };
      const observer = new MutationObserver(syncSoon);
      observer.observe(document.body, { childList: true });
      window.addEventListener("click", syncSoon, true);
      window.addEventListener("pointerdown", syncSoon, true);
      window.addEventListener("hashchange", syncSoon);
      sync();
      return () => {
        clearInterval(timer);
        observer.disconnect();
        window.removeEventListener("click", syncSoon, true);
        window.removeEventListener("pointerdown", syncSoon, true);
        window.removeEventListener("hashchange", syncSoon);
        if (typeof unsub === "function") unsub();
        focusButtonEl.removeEventListener("click", onClickFocus);
        actions.remove();
      };
    }
    /** Small window glyph for the DOM-built sidebar-panel hover buttons. */
    const PANEL_FOCUS_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.8" width="12" height="10.4" rx="1.7"/><path d="M2.5 5.8h11"/><path d="M4.7 4.3h1.1"/></svg>';
    /**
     * Sidebar global-panel rows have no action slot, but pinned rows already
     * reveal an action button on hover (the unpin pin). Attach a second,
     * equally-placed hover button to those rows, driven by the same
     * `sidebar.panellist` label→id map as the context menu.
     */
    function installPanelHoverActions(ctx, t, openFocus) {
      const observedRows = new WeakSet();
      const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(() => scan()) : null;
      const scan = () => {
        const rows = slotChoices(ctx, "sidebar.panellist");
        const byLabel = new Map(rows.map((row) => [row.label, row]));
        for (const rowButton of document.querySelectorAll("nav button[aria-label]")) {
          if (rowButton.hasAttribute("aria-haspopup")) continue;
          const label = (rowButton.getAttribute("aria-label") || "").trim();
          const hit = byLabel.get(label);
          if (hit === undefined) continue;
          const entry = rowButton.parentElement;
          if (entry === null) continue;
          let action = null;
          for (const child of entry.children) {
            if (child.classList.contains("dsh-mw-panel-focus-action")) { action = child; break; }
          }
          if (action === null) {
            action = document.createElement("button");
            action.type = "button";
            action.className = "dsh-mw-panel-focus-action";
            action.innerHTML = PANEL_FOCUS_ICON;
            action.addEventListener("click", (event) => {
              event.stopPropagation();
              const id = action.getAttribute("data-dsh-mw-panel-id");
              if (id === null || id === "") return;
              const title = action.getAttribute("data-dsh-mw-panel-label") || panelLabel(ctx, id);
              void openFocus({ kind: "panel", id, title });
            });
            entry.appendChild(action);
          }
          const title = t("menu.openInFocus");
          action.title = title;
          action.setAttribute("aria-label", title);
          action.setAttribute("data-dsh-mw-panel-id", hit.id);
          action.setAttribute("data-dsh-mw-panel-label", hit.label);
          let hasUnpin = false;
          for (const child of entry.children) {
            if (child !== action && child !== rowButton && child.tagName === "BUTTON") hasUnpin = true;
          }
          entry.setAttribute("data-dsh-mw-panel-entry", hasUnpin ? "with-unpin" : "solo");
          rowButton.setAttribute("data-dsh-mw-panel-row", "");
          const rail = rowButton.getBoundingClientRect().width <= 48 || entry.getBoundingClientRect().width <= 48;
          entry.toggleAttribute("data-dsh-mw-panel-rail", rail);
          if (resizeObserver !== null && !observedRows.has(rowButton)) {
            observedRows.add(rowButton);
            resizeObserver.observe(rowButton);
          }
        }
      };
      const observer = new MutationObserver(scan);
      observer.observe(document.body, { childList: true, subtree: true });
      const timer = setInterval(scan, 400);
      scan();
      return () => {
        clearInterval(timer);
        if (resizeObserver !== null) resizeObserver.disconnect();
        observer.disconnect();
        for (const el of document.querySelectorAll(".dsh-mw-panel-focus-action")) el.remove();
        for (const el of document.querySelectorAll("[data-dsh-mw-panel-entry]")) {
          el.removeAttribute("data-dsh-mw-panel-entry");
          el.removeAttribute("data-dsh-mw-panel-rail");
        }
        for (const el of document.querySelectorAll("[data-dsh-mw-panel-row]")) el.removeAttribute("data-dsh-mw-panel-row");
      };
    }
    function focusButton(t, onClick, options = {}) {
      const label = options.label ?? t("focus.button");
      return react_jsx_runtime.jsxs("button", {
        type: "button",
        className: `dsh-mw-focus-button${options.className === undefined ? "" : " " + options.className}`,
        title: options.title ?? label,
        "aria-label": options.title ?? label,
        onClick,
        children: [
          react_jsx_runtime.jsx(primitives.IconRightUpOutlineRegular, { size: 14, "aria-hidden": true }, "icon"),
          react_jsx_runtime.jsx("span", { children: label }, "label")
        ]
      });
    }
    function HeaderFocusButton(props) {
      const { t, sessionId, openFocus, isFocusWindow } = props;
      if (isFocusWindow || typeof sessionId !== "string" || sessionId === "") return null;
      return focusButton(t, () => { void openFocus({ kind: "session", id: sessionId }, { full: true }); }, {
        label: t("focus.button"),
        title: t("menu.openInWindow")
      });
    }
    /**
     * Session-row hover quick action: rides the row's own
     * `sidebar.workspaces.session.row.action` list (after "..."、archive、pin),
     * so it appears and disappears with the row's other hover controls.
     */
    function SessionRowFocusAction(props) {
      const { t, sessionId, displayTitle, openFocus } = props;
      if (typeof sessionId !== "string" || sessionId === "") return null;
      return react_jsx_runtime.jsx(primitives.Tooltip, {
        label: t("menu.openInFocus"),
        side: "bottom",
        align: "end",
        delayMs: 500,
        portal: true,
        children: react_jsx_runtime.jsx("button", {
          type: "button",
          className: "dsh-mw-session-focus-action",
          "aria-label": t("menu.openInFocus"),
          onClick: (event) => {
            event.stopPropagation();
            void openFocus({ kind: "session", id: sessionId, title: typeof displayTitle === "string" ? displayTitle : undefined });
          },
          children: react_jsx_runtime.jsx(primitives.IconWindowOutlineRegular, { size: 14, "aria-hidden": true })
        })
      });
    }
    function FocusSettingsView(props) {
      const { t, anchor, renderFactorySlot } = props;
      const close = () => { try { window.close(); } catch {} };
      const title = anchor.title !== "" ? anchor.title : t("focus.button");
      return react_jsx_runtime.jsxs("div", {
        className: "dsh-mw-focus-settings",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": title,
        children: [
          react_jsx_runtime.jsxs("div", {
            className: "dsh-mw-focus-settings-bar",
            children: [
              react_jsx_runtime.jsx("span", { className: "dsh-mw-focus-settings-title", children: title }, "title"),
              react_jsx_runtime.jsx("button", { type: "button", className: "dsh-mw-focus-settings-close", onClick: close, children: t("focus.close") }, "close")
            ]
          }, "bar"),
          react_jsx_runtime.jsx("div", {
            className: "dsh-mw-focus-settings-body",
            children: renderFactorySlot("settings.section.view", { id: anchor.settings, close })
          }, "body")
        ]
      });
    }
    function installFocusMenus(ctx, t, openFocus) {
      const sessionTitle = (sessionId, known) => {
        if (typeof known === "string" && known !== "") return known;
        const row = ctx.get("sessions").list.getSnapshot().byId[sessionId];
        return typeof row?.displayTitle === "string" ? row.displayTitle : "";
      };
      const openSession = (sessionId, knownTitle) => {
        void openFocus({ kind: "session", id: sessionId, title: sessionTitle(sessionId, knownTitle) });
      };
      // Built-in context-menu registrations: session rows/breadcrumbs and the
      // header ellipsis use the framework's own right-click path.
      ctx.effect(() => ctx.contextMenus.register({
        id: "multi-window.focus.session",
        target: "session",
        order: 550,
        resolve: (value) => [{
          id: "open-focus-window",
          label: t("menu.openInFocus"),
          run: () => { openSession(value.sessionId, value.displayTitle); }
        }]
      }), "multi-window: session focus menu");
      ctx.effect(() => ctx.contextMenus.register({
        id: "multi-window.focus.session-header",
        target: "sessionHeader",
        order: 550,
        resolve: (value) => {
          if (typeof value?.sessionId !== "string" || value.sessionId === "") return [];
          return [{
            id: "open-focus-window",
            label: t("menu.openInFocus"),
            run: () => { openSession(value.sessionId); }
          }];
        }
      }), "multi-window: session header focus menu");
      ctx.effect(() => ctx.contextMenus.register({
        id: "multi-window.focus.nav",
        target: "multiWindowNav",
        order: 100,
        resolve: (value) => {
          if (value === null || typeof value !== "object" || typeof value.kind !== "string" || typeof value.id !== "string") return [];
          return [{
            id: "open-focus-window",
            label: t("menu.openInFocus"),
            run: () => { void openFocus(value); }
          }];
        }
      }), "multi-window: navigation focus menu");

      // Sidebar panel rows, the More menu and Settings navigation do not have a
      // context-menu trigger of their own. Identify them by their stable roles
      // and labels, then open the same built-in menu surface for our target.
      const onContextMenu = (event) => {
        if (event.defaultPrevented || !(event.target instanceof Element)) return;
        const element = event.target;
        const panels = slotChoices(ctx, "sidebar.panellist");
        const panelByLabel = new Map(panels.map((row) => [row.label, row]));
        const settingsRows = slotChoices(ctx, "settings.section");
        const settingsByLabel = new Map(settingsRows.map((row) => [row.label, row]));
        let target;
        const dialog = element.closest('[data-shortcut-modal="settings"]');
        if (dialog !== null) {
          const button = element.closest("nav button");
          if (button !== null && dialog.contains(button)) {
            const text = (button.innerText || button.getAttribute("aria-label") || "").trim().replace(/\s+/gu, " ");
            const hit = settingsByLabel.get(text) ?? settingsRows.find((row) => text === row.label || text.startsWith(row.label));
            if (hit !== undefined) target = { kind: "settings", id: hit.id, title: hit.label };
          }
        } else {
          const menuItem = element.closest('[role="menu"] [role="menuitem"]');
          if (menuItem !== null) {
            // Text is the reliable discriminator: pin/unpin rows are icon
            // buttons with no label text, while panel rows show their label.
            const text = (menuItem.innerText || "").trim().replace(/\s+/gu, " ");
            const hit = panelByLabel.get(text);
            if (hit !== undefined) target = { kind: "panel", id: hit.id, title: hit.label };
            else if (/^(设置|Settings)(…|\.\.\.)?$/iu.test(text)) target = { kind: "settings", id: "general", title: text };
          } else {
            const button = element.closest("nav button[aria-label]");
            if (button !== null && !button.hasAttribute("aria-haspopup")) {
              const hit = panelByLabel.get(button.getAttribute("aria-label") || "");
              if (hit !== undefined) target = { kind: "panel", id: hit.id, title: hit.label };
            }
          }
        }
        if (target === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        let x = event.clientX;
        let y = event.clientY;
        if (x === 0 && y === 0) {
          const rect = element.getBoundingClientRect();
          x = rect.left + 8;
          y = rect.bottom;
        }
        ctx.contextMenus.open({ kind: "multiWindowNav", value: target }, { x, y });
      };
      ctx.effect(() => {
        document.addEventListener("contextmenu", onContextMenu, true);
        return () => document.removeEventListener("contextmenu", onContextMenu, true);
      }, "multi-window: navigation context menu");
    }
    /** Required services: the slot registry, dictionaries, navigation, Session state. */
    const inject = ["slots", "locale", "uiWorkspace", "sessions", "contextMenus", "layout"];
    /**
     * Client plugin body: dictionaries, focus-window launchers, built-in
     * right-click actions, and the target selector for a focus window.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), "multi-window: dictionaries");
      const t = ctx.locale.bind(NS);
      const anchor = readAnchor();
      const isFocusWindow = anchor.focus === true;
      /**
       * Ask the Node half for a focus window on one target.
       *
       * The Node half owns the window: it resolves this Host's authenticated URL
       * and starts a separate window process on it, so nothing here depends on
       * the browser's popup rules. The title rides along so the window can name
       * itself before its content has loaded. `focus` is the target shape, not
       * a URL state; the Node half turns it into hash keys and a window profile.
       */
      const openFocus = async (target, options = {}) => {
        const query = new URLSearchParams();
        // The title-bar buttons keep the original full multi-window behaviour;
        // right-click "在专注小窗中打开" keeps the chrome-free focus window.
        query.set("focus", options.full === true ? "0" : "1");
        if (target?.kind === "session" && typeof target.id === "string" && target.id !== "") {
          query.set("session", target.id);
          const title = target.title ?? ctx.get("sessions").list.getSnapshot().byId[target.id]?.displayTitle;
          if (typeof title === "string" && title !== "") query.set("title", title);
        } else if (target?.kind === "panel" && typeof target.id === "string" && target.id !== "") {
          query.set("panel", target.id);
          const title = target.title ?? panelLabel(ctx, target.id);
          if (typeof title === "string" && title !== "") query.set("title", title);
        } else if (target?.kind === "settings" && typeof target.id === "string" && target.id !== "") {
          query.set("settings", target.id);
          if (typeof target.title === "string" && target.title !== "") query.set("title", target.title);
        } else {
          return;
        }
        try {
          const response = await fetch(`${OPEN_ROUTE}?${query}`);
          if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.error ?? `multi-window: open route failed (${response.status})`);
          }
        } catch (error) {
          console.error("multi-window: cannot open the focus window", error);
          publishFailure({ text: t("toast.openFailed"), seq: ++failureSeq });
        }
      };

      ctx.effect(() => ensureFocusStyles(), "multi-window: focus styles");
      ctx.slots.inject("shell.overlay", () => ctx.slots.register({
        name: "shell.overlay",
        id: "multi-window.failure-toast",
        inject: () => ({})
      }, FailureToast));
      // Non-Session main panels have no shared header slot: mount a small
      // launcher straight on the document; it only appears while a global
      // panel is active, and never inside a focus window.
      if (!isFocusWindow) ctx.effect(() => installPanelFocusLauncher(ctx, t, openFocus), "multi-window: panel launcher");
      if (!isFocusWindow) ctx.effect(() => installPanelHoverActions(ctx, t, openFocus), "multi-window: panel hover actions");
      // Conversation page: put the launcher in the real title-row utility slot.
      ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
        name: "conversation.session.header.utilities",
        id: "multi-window.focus",
        order: 20,
        locale: NS,
        inject: () => ({ openFocus, isFocusWindow })
      }, HeaderFocusButton));
      // Session rows: add one more button to the hover quick-action strip they
      // already own (the strip with the "..." menu, archive and pin buttons).
      ctx.slots.inject("sidebar.workspaces.session.row.action", () => ctx.slots.register({
        name: "sidebar.workspaces.session.row.action",
        id: "multi-window.focus-action",
        order: 300,
        locale: NS,
        inject: () => ({ openFocus })
      }, SessionRowFocusAction));

      installFocusMenus(ctx, t, openFocus);

      // A window raised by the Host carries a focus target. Hide the shell
      // chrome here (plain DOM, never changing the shared layout preferences),
      // then select the requested Session or main panel once it is registered.
      if (anchor.focus) {
        ctx.effect(() => installFocusShell(anchor), "multi-window: focus shell");
        if (anchor.settings !== "") {
          ctx.slots.inject("shell.overlay", () => ctx.slots.register({
            name: "shell.overlay",
            id: "multi-window.focus-settings",
            order: 10,
            locale: NS,
            inject: () => ({ anchor })
          }, FocusSettingsView));
        }
      }
      if (anchor.panel !== "") {
        ctx.effect(() => followPanel(ctx, anchor.panel, t), "multi-window: focused panel");
      }
      if (anchor.session !== "") {
        ctx.effect(() => followAnchor(ctx, anchor.session), "multi-window: anchored session");
      }
    }
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});

//# sourceMappingURL=client.js.map
