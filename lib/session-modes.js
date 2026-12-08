/**
 * Per-session mode keys: `restricted` (--restricted), `bare` (--bare) and `pluginDirs` (--plugin-dir). Their checks, fork copies and CLI args.
 * restricted: the CLI removes code-running tools, ignores user/project/local settings files and refuses bypassPermissions;
 *   the GUI mirrors the refusal (no switch to bypassPermissions while it is on) and leaves `auto` alone: the CLI does not refuse it.
 * bare: the CLI skips hooks (so the GUI's verify Stop hook does not run), CLAUDE.md discovery, auto-memory and OAuth/keychain
 *   sign-in (an API key only). The GUI passes the flag and explains this in the panel; it changes nothing else.
 * Safe mode is separate and can be on together with both.
 */
const { httpError } = require('./http-utils');
const { checkPluginDirs, startupDirs } = require('./plugin-dirs');

const FLAG_KEYS = ['restricted', 'bare']; // true / false keys, checked like session-options FLAG_KEYS
const COPIED_KEYS = ['restricted', 'bare', 'pluginDirs']; // keys a fork keeps

/**
 * @param {object} patch the request body @param {object} current the session as stored
 * @returns {object} the changes to store for mode keys
 * @throws {Error} 400 for an unusable plugin list, or bypassPermissions requested in a restricted session
 */
function modeChanges(patch, current) {
  const changes = {};
  if (patch.pluginDirs !== undefined) changes.pluginDirs = checkPluginDirs(patch.pluginDirs, current.pluginDirs);
  const restricted = patch.restricted ?? current.restricted;
  if (restricted === true && patch.mode === 'bypassPermissions') throw httpError(400, 'במצב מוגבל Claude Code מסרב למצב "הכול מותר"');
  // restricted turned on in a mode the CLI refuses: back to asking (as safe mode does).
  if (patch.restricted === true && current.mode === 'bypassPermissions' && patch.mode === undefined) changes.mode = 'default';
  return changes;
}

/**
 * @param {object} session @param {(flag:string)=>boolean} supports does the installed CLI list the flag
 * @returns {string[]} flags and values for mode keys, each value its own argument
 */
function modeArgs(session, supports) {
  const args = [];
  if (session.restricted === true && supports('--restricted')) args.push('--restricted');
  if (session.bare === true && supports('--bare')) args.push('--bare');
  if (supports('--plugin-dir')) for (const dir of startupDirs(session.pluginDirs)) args.push('--plugin-dir', dir);
  return args;
}

module.exports = { FLAG_KEYS, COPIED_KEYS, modeChanges, modeArgs };
