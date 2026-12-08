/** Which permission prompt tool a session's CLI process is started with (--permission-prompt-tool). */

/**
 * @param {object} session Store session @param {(flag:string)=>boolean} supports does the installed CLI list the flag
 * @returns {string[]} flags and values, each value its own argument
 */
function promptToolArgs(session, supports) {
  // A scheduled run that never waits for a person (`session.noPrompts`): nobody answers, so anything that would prompt is
  // denied by the CLI itself (never approved). Without the flag in --help the stdio tool stays, as for every session.
  if (session.noPrompts && supports('--permission-prompts')) return ['--permission-prompts', 'none'];
  // Permission prompts reach the GUI (as can_use_tool control requests) only with the stdio prompt tool.
  // Without it, 2.1.x denies them ("you haven't granted it yet") even though --permission-prompts defaults to "host".
  return ['--permission-prompt-tool', 'stdio'];
}

module.exports = { promptToolArgs };
