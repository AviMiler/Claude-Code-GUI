/**
 * Builds the argument list for one long-lived `claude -p` process in stream-json mode.
 * Every optional flag is checked against the detected capabilities, so older CLIs still start.
 */
const fs = require('fs');
const path = require('path');
const { cliPermissionMode, hasFlag } = require('./cli-capabilities');
const { uploadsDir } = require('./uploads');
const { optionArgs } = require('./session-options');
const { promptToolArgs } = require('./cli-flags/prompt-tool');
const { streamFlagArgs } = require('./cli-flags/stream-flags');
const { hookSettings } = require('./verify/verify-hook-settings');

const SETTINGS_DIR = path.join(process.env.CLAUDE_GUI_DATA || path.join(__dirname, '..', 'data'), 'session-settings');

/**
 * Per-session settings go through a file, not a JSON argument: cmd.exe mangles quotes in arguments.
 * The verify loop's Stop hook (lib/verify/) is merged in beside the output style; both only with --settings.
 * @returns {string|null} path of the written file, or null when the session has no extra settings.
 */
function writeSessionSettings(session, port, supports) {
  if (!supports('--settings')) return null;
  const settings = { ...hookSettings(session.id, port) };
  if (session.outputStyle) settings.outputStyle = session.outputStyle;
  if (!Object.keys(settings).length) return null;
  fs.mkdirSync(SETTINGS_DIR, { recursive: true });
  const file = path.join(SETTINGS_DIR, `${session.id}.json`);
  fs.writeFileSync(file, JSON.stringify(settings, null, 2));
  return file;
}

/**
 * @param {object} session Store session (mode, model, effort, fallbackModel, agent, addDirs, outputStyle, claudeSessionId, forkPending).
 * @param {{model:string}} config
 * @param {{flags:string[], permissionModes:string[]}} capabilities
 * @param {string[]} [extra] appended last (for callers that add flags of their own)
 * @returns {string[]}
 * @example buildArgs({ mode: 'plan', addDirs: [] }, { model: '' }, capabilities)
 */
function buildArgs(session, config, capabilities, extra = []) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'];
  const supports = flag => hasFlag(capabilities, flag);
  if (supports('--include-partial-messages')) args.push('--include-partial-messages');
  args.push(...streamFlagArgs(supports));
  // Messages the CLI takes in come back as replays with their uuid: how a mid-turn correction is known to have joined.
  if (supports('--replay-user-messages')) args.push('--replay-user-messages');
  args.push(...promptToolArgs(session, supports));
  // A live switch into bypass mode may be refused; the runtime then restarts the process with this flag.
  args.push('--permission-mode', cliPermissionMode(session.mode, capabilities));

  const model = session.model || config.model;
  if (model) args.push('--model', model);
  if (session.effort && supports('--effort')) args.push('--effort', session.effort);
  if (session.agent && supports('--agent')) args.push('--agent', session.agent);
  args.push(...optionArgs(session, config, supports));
  for (const dir of session.addDirs || []) args.push('--add-dir', dir);
  // Files attached in the GUI live here; Claude reads them without a permission prompt.
  if (supports('--add-dir')) args.push('--add-dir', uploadsDir());

  const settingsFile = writeSessionSettings(session, config.port, supports);
  if (settingsFile) args.push('--settings', settingsFile);

  if (session.claudeSessionId) {
    args.push('--resume', session.claudeSessionId);
    // After a rewind: the conversation is resumed up to this answer. A hidden flag, so not checked against --help (a failed start is handled by the rewind).
    if (/^[0-9a-f-]{36}$/i.test(session.resumeAt || '')) args.push('--resume-session-at', session.resumeAt);
    if (session.forkPending && supports('--fork-session')) args.push('--fork-session');
  }
  return [...args, ...extra];
}

module.exports = { buildArgs };
