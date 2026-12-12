/** Optional stream flags added to a session's CLI arguments: hook lifecycle events and subagent text (shown in the conversation). */

const STREAM_FLAGS = ['--include-hook-events', '--forward-subagent-text'];

/**
 * @param {(flag:string)=>boolean} supports does the installed CLI list the flag
 * @returns {string[]} flags and values, each value its own argument (only flags `--help` lists)
 */
function streamFlagArgs(supports) {
  return STREAM_FLAGS.filter(flag => supports(flag));
}

module.exports = { streamFlagArgs, STREAM_FLAGS };
