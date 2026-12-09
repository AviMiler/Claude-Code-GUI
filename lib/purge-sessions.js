/**
 * After a successful `claude purge --yes <folder>` the GUI sessions of that folder have lost their CLI conversation: they are deleted
 * from the list (deleteSession: stops a running one, sweeps attachments, tells the browsers). Matched: a session whose own `cwd` is the
 * folder (not a subfolder, and not a session in its own worktree: its CLI data is keyed by the worktree path, which purge does not touch;
 * not a chat). public/js/purge-sessions.js is the same rule for the confirmation text: change them together.
 */
const store = require('./session-store');
const { deleteSession } = require('./session-delete');

const isWindows = process.platform === 'win32';
// Slashes, repeated and trailing separators do not matter; case does only off Windows (the file system's rule).
const keyOf = (folder, windows) => { const flat = String(folder).replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/$/, ''); return windows ? flat.toLowerCase() : flat; };

/**
 * @param {object[]} sessions the stored sessions @param {string} folder the purged project folder @param {boolean} [windows] case-insensitive match
 * @returns {object[]} the sessions the purge of `folder` takes the conversation of
 */
function sessionsOfFolder(sessions, folder, windows = isWindows) {
  const key = keyOf(folder, windows);
  return sessions.filter(session => session.chat !== true && typeof session.cwd === 'string' && keyOf(session.cwd, windows) === key);
}

/**
 * @param {string[]} args the checked purge arguments (cli-purge.js: ['purge', ...flags, absoluteFolder])
 * @param {{code:number|null, error:string|null}} result of running the CLI
 * @returns {Promise<{removed:string[], failed:string[]}>} ids of the sessions deleted, and of those whose delete threw; both empty for a dry run or a purge that did not finish with exit code 0
 */
async function removePurgedSessions(args, result) {
  const done = { removed: [], failed: [] };
  if (!args.includes('--yes') || result.code !== 0 || result.error) return done;
  for (const session of sessionsOfFolder(store.list(), args[args.length - 1])) {
    try { await deleteSession(session.id); done.removed.push(session.id); } catch (error) {
      console.error('[purge] session not deleted:', session.id, error.message);
      done.failed.push(session.id);
    }
  }
  return done;
}

module.exports = { sessionsOfFolder, removePurgedSessions };
