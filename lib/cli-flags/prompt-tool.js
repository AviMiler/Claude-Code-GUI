/** Which permission prompt tool a session's CLI process is started with (--permission-prompt-tool). */

/**
 * @param {object} session Store session @param {(flag:string)=>boolean} supports does the installed CLI list the flag
 * @returns {string[]} flags and values, each value its own argument
 */
function promptToolArgs(session, supports) {
  // Permission prompts reach the GUI (as can_use_tool control requests) only with the stdio prompt tool.
  // Without it, 2.1.x denies them ("you haven't granted it yet") even though --permission-prompts defaults to "host".
  return ['--permission-prompt-tool', 'stdio'];
}

module.exports = { promptToolArgs };
