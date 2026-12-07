/** Extension point for future per-session mode keys: their extra keys, patch checks and CLI args. Contributes none yet. */

const FLAG_KEYS = []; // true / false keys, checked like session-options FLAG_KEYS
const COPIED_KEYS = []; // keys a fork keeps

/**
 * @param {object} patch the request body @param {object} current the session as stored
 * @returns {object} the changes to store for mode keys (none yet)
 */
function modeChanges(patch, current) {
  return {};
}

/**
 * @param {object} session @param {(flag:string)=>boolean} supports does the installed CLI list the flag
 * @returns {string[]} flags and values for mode keys (none yet)
 */
function modeArgs(session, supports) {
  return [];
}

module.exports = { FLAG_KEYS, COPIED_KEYS, modeChanges, modeArgs };
