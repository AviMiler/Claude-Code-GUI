/** Optional stream flags (hook events, subagent text) added to a session's CLI arguments; none yet. */

/**
 * @param {(flag:string)=>boolean} supports does the installed CLI list the flag
 * @returns {string[]} flags and values, each value its own argument
 */
function streamFlagArgs(supports) {
  return [];
}

module.exports = { streamFlagArgs };
