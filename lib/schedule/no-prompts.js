/**
 * How a scheduled task with `noPrompts` ("never wait for a person") runs on the installed CLI. Always a denial, never an approval:
 *  - the CLI lists --permission-prompts: the task's own mode stays and cli-flags/prompt-tool.js starts the CLI with
 *    `--permission-prompts none` (what would prompt is denied);
 *  - otherwise, if its modes include dontAsk: the run uses mode `dontAsk` instead (whatever no rule allows is denied);
 *  - otherwise nothing is possible: the run asks as usual (the form shows the option disabled).
 */

/**
 * @param {{noPrompts?:boolean, mode:string}} task
 * @param {{flags:string[], permissionModes:string[]}} capabilities
 * @returns {{mode:string, noPrompts:boolean}} the mode the run's session gets and whether it carries the `noPrompts` session option
 * @example runSettings({ noPrompts: true, mode: 'acceptEdits' }, { flags: [], permissionModes: ['dontAsk'] }) // { mode: 'dontAsk', noPrompts: false }
 */
function runSettings(task, capabilities) {
  if (!task.noPrompts) return { mode: task.mode, noPrompts: false };
  if (capabilities.flags.includes('--permission-prompts')) return { mode: task.mode, noPrompts: true };
  if (capabilities.permissionModes.includes('dontAsk')) return { mode: 'dontAsk', noPrompts: false };
  return { mode: task.mode, noPrompts: false };
}

module.exports = { runSettings };
