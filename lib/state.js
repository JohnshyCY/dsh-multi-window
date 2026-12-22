// dsh-multi-window — shared Host state.
//
// The sidecar windows are separate Electron processes with their own Chromium
// profiles, while the main Desktop window uses a custom `dsh-app://` origin.
// Browser localStorage is therefore partitioned by design. This module keeps
// the small, explicitly preferred part of that state in one Host-owned file so
// every window sees the same front-end preferences and so the next launch can
// rebuild the multi-window workspace.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const STATE_VERSION = 1;
export const DEFAULT_REMEMBER_WORKSPACE = true;

/** Preferences that are user-visible settings, never per-window transient UI state. */
const SHARED_PREFERENCE_PATTERNS = [
  /^dsh-[a-z0-9-]+\.prefs$/u,
  /^dsh\.keybindings\.v1$/u,
  /^dsh\.workspace\.view\./u,
  /^dsh\.terminal\.shell$/u,
  /^dsh\.sessionPanel\.sectionOrder$/u,
  /^dsh\.sidebar-files\.workspace-search\.v1$/u,
  /^dsh\.schedule\.recent-time-zones\.v1$/u,
  /^dsh\.agent-preset\.composer-notice-dismissed$/u,
  /^dsh\.forge\.worktreeNamePrefixed$/u,
  /^dsh-better-ui-motion\.settings\.v1$/u,
  /^dsh-undo-savepoint-keys$/u,
  /^ofm[.:]/u,
];

export function isSharedPreferenceKey(key) {
  return typeof key === "string" && key.length > 0 && key.length <= 512
    && SHARED_PREFERENCE_PATTERNS.some((pattern) => pattern.test(key));
}

export function stateDirFromEnv(env = process.env) {
  const override = env.DSH_MULTI_WINDOW_STATE_DIR;
  if (typeof override === "string" && override.trim() !== "") return override;
  return join(homedir(), ".dsh", "multi-window");
}

export function stateFile(dir) {
  return join(dir, "state.json");
}

export function windowsDir(dir) {
  return join(dir, "windows");
}

function plainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function normalizeState(raw) {
  const source = plainObject(raw);
  const settings = plainObject(source.settings);
  const preferences = plainObject(source.preferences);
  const entries = {};
  for (const [key, value] of Object.entries(plainObject(preferences.entries))) {
    if (isSharedPreferenceKey(key) && typeof value === "string") entries[key] = value;
  }
  const removed = Array.isArray(preferences.removed)
    ? [...new Set(preferences.removed.filter(isSharedPreferenceKey))].slice(-2000)
    : [];
  return {
    version: STATE_VERSION,
    settings: {
      rememberWorkspace: settings.rememberWorkspace !== false,
    },
    preferences: {
      revision: Number.isSafeInteger(preferences.revision) && preferences.revision >= 0 ? preferences.revision : 0,
      entries,
      removed,
    },
    updatedAt: Number.isFinite(source.updatedAt) ? source.updatedAt : 0,
  };
}

function writeJsonAtomic(file, value) {
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, JSON.stringify(value, null, 2) + "\n", "utf8");
  renameSync(temp, file);
}

export class MultiWindowState {
  constructor(dir = stateDirFromEnv()) {
    this.dir = dir;
    this.file = stateFile(dir);
    this.data = this.load();
    this.writeChain = Promise.resolve();
  }

  load() {
    try {
      if (!existsSync(this.file)) return normalizeState(null);
      return normalizeState(JSON.parse(readFileSync(this.file, "utf8")));
    } catch (error) {
      console.warn("multi-window: ignoring unreadable shared state", error?.message ?? error);
      return normalizeState(null);
    }
  }

  persist() {
    this.data.updatedAt = Date.now();
    const snapshot = JSON.stringify(this.data);
    this.writeChain = this.writeChain
      .catch(() => {})
      .then(() => {
        try {
          mkdirSync(this.dir, { recursive: true });
          const temp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
          writeFileSync(temp, snapshot, "utf8");
          renameSync(temp, this.file);
        } catch (error) {
          console.warn("multi-window: cannot persist shared state", error?.message ?? error);
          throw error;
        }
      });
    return this.writeChain;
  }

  settingsSnapshot() {
    return { ...this.data.settings };
  }

  async updateSettings(patch) {
    if (plainObject(patch) && typeof patch.rememberWorkspace === "boolean") {
      this.data.settings.rememberWorkspace = patch.rememberWorkspace;
      await this.persist();
    }
    return this.settingsSnapshot();
  }

  preferencesSnapshot() {
    return {
      revision: this.data.preferences.revision,
      entries: { ...this.data.preferences.entries },
      removed: [...this.data.preferences.removed],
    };
  }

  async updatePreferences(body) {
    const payload = plainObject(body);
    const set = plainObject(payload.set);
    const remove = Array.isArray(payload.remove) ? payload.remove : [];
    let changed = false;
    for (const [key, value] of Object.entries(set)) {
      if (!isSharedPreferenceKey(key) || typeof value !== "string" || value.length > 2_000_000) continue;
      if (this.data.preferences.entries[key] !== value) {
        this.data.preferences.entries[key] = value;
        changed = true;
      }
      const tombIndex = this.data.preferences.removed.indexOf(key);
      if (tombIndex >= 0) {
        this.data.preferences.removed.splice(tombIndex, 1);
        changed = true;
      }
    }
    for (const key of remove) {
      if (!isSharedPreferenceKey(key)) continue;
      if (Object.prototype.hasOwnProperty.call(this.data.preferences.entries, key)) {
        delete this.data.preferences.entries[key];
        changed = true;
      }
      if (!this.data.preferences.removed.includes(key)) {
        this.data.preferences.removed.push(key);
        if (this.data.preferences.removed.length > 2000) this.data.preferences.removed.shift();
        changed = true;
      }
    }
    if (changed) {
      this.data.preferences.revision += 1;
      await this.persist();
    }
    return this.preferencesSnapshot();
  }

  /**
   * Open sidecar windows write one small geometry/target record each. Keeping
   * the records separate avoids a write conflict between processes, and a
   * normal window close removes its record so the manifest is the workspace at
   * the last exit rather than a history of every window ever opened.
   */
  listWindowRecords() {
    const dir = windowsDir(this.dir);
    let files = [];
    try {
      files = readdirSync(dir).filter((name) => name.endsWith(".json"));
    } catch {
      return [];
    }
    const records = [];
    for (const name of files) {
      try {
        const file = join(dir, name);
        const record = JSON.parse(readFileSync(file, "utf8"));
        if (record !== null && typeof record === "object" && typeof record.key === "string" && record.key !== "") {
          records.push({ ...record, file });
        }
      } catch {}
    }
    return records.sort((left, right) => (left.updatedAt ?? 0) - (right.updatedAt ?? 0));
  }

  removeWindowRecord(file) {
    try { unlinkSync(file); } catch {}
  }

  clearWindowRecords() {
    const dir = windowsDir(this.dir);
    let files = [];
    try { files = readdirSync(dir).filter((name) => name.endsWith(".json")); } catch { return; }
    for (const name of files) {
      try { unlinkSync(join(dir, name)); } catch {}
    }
  }
}

/** Read the shared preference map for a fresh sidecar window (pre-load seed). */
export function readPreferenceSnapshot(dir = stateDirFromEnv()) {
  try {
    const file = stateFile(dir);
    if (!existsSync(file)) return {};
    const state = normalizeState(JSON.parse(readFileSync(file, "utf8")));
    return state.preferences.entries;
  } catch {
    return {};
  }
}

/** Build a token-free descriptor suitable for the on-disk window manifest. */
export function windowRecord(windowKey, profileKey, url, bounds, maximized) {
  return {
    version: STATE_VERSION,
    key: windowKey,
    profileKey,
    target: {
      session: url.searchParams.get("session") ?? undefined,
      panel: url.searchParams.get("panel") ?? undefined,
      settings: url.searchParams.get("settings") ?? undefined,
      env: url.searchParams.get("env") ?? undefined,
      focus: url.searchParams.get("focus") ?? undefined,
    },
    bounds: bounds ?? undefined,
    maximized: maximized === true,
    pid: process.pid,
    updatedAt: Date.now(),
  };
}

export function writeWindowRecord(file, record) {
  try {
    mkdirSync(join(file, ".."), { recursive: true });
    writeJsonAtomic(file, record);
  } catch (error) {
    console.warn("multi-window: cannot write window record", error?.message ?? error);
  }
}

export function removeWindowRecord(file) {
  try { unlinkSync(file); } catch {}
}

// `writeJsonAtomic` is kept private to the module; export the helper used by
// callers that already own a directory is unnecessary.
