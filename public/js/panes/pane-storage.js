/** Per-browser memory of the pane area (localStorage, JSON); a blocked or broken store falls back to the default. */

/** @returns {*} the saved value, or `fallback` when nothing usable is saved */
export function recall(key, fallback) {
  try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch { return fallback; }
}

/** Saves a JSON value under `key`; a blocked store is ignored. */
export function remember(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be blocked */ }
}
