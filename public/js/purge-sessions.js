/** Which GUI sessions a `claude purge <folder>` removes from the list: the same rule as lib/purge-sessions.js (change them together). */
const isWindows = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);
const keyOf = (folder, windows) => { const flat = String(folder).replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/$/, ''); return windows ? flat.toLowerCase() : flat; };

/**
 * @param {Iterable<object>} sessions the GUI sessions @param {string} folder the folder to purge @param {boolean} [windows] case-insensitive match
 * @returns {object[]} sessions whose own folder is `folder`: not a subfolder, not a chat, not a session in its own worktree
 */
export function sessionsOfFolder(sessions, folder, windows = isWindows) {
  const key = keyOf(folder, windows);
  return [...sessions].filter(session => session.chat !== true && typeof session.cwd === 'string' && keyOf(session.cwd, windows) === key);
}
