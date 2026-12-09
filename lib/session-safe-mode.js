/**
 * The permission modes a session refuses, in one place. Safe mode (a person always approves) forbids the two modes that approve
 * by themselves (`dontAsk` stays: it only denies). `restricted` (CLI --restricted) forbids only `bypassPermissions`, as the CLI does
 * (`auto` is the CLI's call). A guard on the mode the GUI sets, not a sandbox: the CLI's own rules are unchanged.
 * public/js/modes.js `availableModes` has the same two lists for the menus: change them together.
 */
const { httpError } = require('./http-utils');

const FORBIDDEN_MODES = ['bypassPermissions', 'auto'];
const RESTRICTED_FORBIDDEN_MODES = ['bypassPermissions'];

const SAFE_MESSAGE = 'במצב בטוח אי אפשר לעבור למצב שמאשר בלי אדם';
const RESTRICTED_MESSAGE = 'במצב מוגבל Claude Code מסרב למצב "הכול מותר"';

const isForbidden = mode => FORBIDDEN_MODES.includes(mode);

/**
 * @param {string} mode a normalized permission mode
 * @param {{safeMode?:boolean, restricted?:boolean}} [limits] a session, or the values a request would give it
 * @returns {string|null} the Hebrew reason the session refuses the mode, or null when it allows it
 */
function modeRefusal(mode, limits) {
  if (limits?.safeMode === true && isForbidden(mode)) return SAFE_MESSAGE;
  if (limits?.restricted === true && RESTRICTED_FORBIDDEN_MODES.includes(mode)) return RESTRICTED_MESSAGE;
  return null;
}

/** @throws {Error} 400 with the reason when the session refuses the mode */
function assertModeAllowed(mode, limits) {
  const reason = modeRefusal(mode, limits);
  if (reason) throw httpError(400, reason);
}

module.exports = { isForbidden, modeRefusal, assertModeAllowed };
