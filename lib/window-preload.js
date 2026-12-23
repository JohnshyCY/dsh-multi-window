// Pass the session anchor captured from the launching URL into the DSH page
// before its scripts boot. The Host's token login redirects to "./" and may
// drop the URL hash on DSH 0.3.0-rc.4, so the hash alone is not reliable.
const { contextBridge, ipcRenderer } = require("electron");

// Seed shared front-end preferences from the Host snapshot before page scripts
// read localStorage. The sidecar has its own Chromium profile, so without
// this its first render would use defaults or an old local copy.
try {
  const snapshot = ipcRenderer.sendSync("dsh-mw:prefs:snapshot");
  if (snapshot !== null && typeof snapshot === "object") {
    for (const [key, value] of Object.entries(snapshot)) {
      if (typeof value !== "string") continue;
      try { localStorage.setItem(key, value); } catch {}
    }
  }
} catch {
  // Preference hydration is optional; never block the window from loading.
}

const PREFIX = "--dsh-multi-window-anchor=";
const argument = process.argv.find(
  (value) => typeof value === "string" && value.startsWith(PREFIX),
);

if (argument !== undefined) {
  try {
    const anchor = JSON.parse(decodeURIComponent(argument.slice(PREFIX.length)));
    if (anchor !== null && typeof anchor === "object") {
      const session = typeof anchor.session === "string" ? anchor.session : "";
      const panel = typeof anchor.panel === "string" ? anchor.panel : "";
      const settings = typeof anchor.settings === "string" ? anchor.settings : "";
      const title = typeof anchor.title === "string" ? anchor.title : "";
      const env = typeof anchor.env === "string" && anchor.env !== "";
      const focus = anchor.focus === true;
      // A focus window may target a Session, a main panel, or a Settings
      // section. The old anchor required a Session; keep exposing whenever the
      // shell has anything to say and let the client route the target.
      if (session !== "" || panel !== "" || settings !== "" || env || focus || title !== "") {
        contextBridge.exposeInMainWorld("dshMultiWindowAnchor", Object.freeze({
          session,
          title,
          panel,
          settings,
          env,
          focus,
        }));
        if (focus) {
          const mark = () => {
            if (document.documentElement) document.documentElement.setAttribute("data-dsh-multi-window-focus", "");
          };
          if (document.documentElement) mark();
          else document.addEventListener("DOMContentLoaded", mark, { once: true });
        }
        if (env) {
          const markEnv = () => {
            if (document.documentElement) document.documentElement.setAttribute("data-dsh-multi-window-env", "");
          };
          if (document.documentElement) markEnv();
          else document.addEventListener("DOMContentLoaded", markEnv, { once: true });
        }
      }
    }
  } catch {
    // A malformed optional anchor must not block the window from loading.
  }
}
