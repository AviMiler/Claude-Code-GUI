/**
 * Strict validation of a session folder's `.claude/launch.json` (pure: no file access except checking a `cwd` folder and
 * the `program` script). The schema follows the Claude Desktop docs (code.claude.com/docs/en/desktop): anything outside it
 * (an unknown field, a wrong type) refuses the whole file with a Hebrew reason instead of guessing. Schema:
 *   { version: string, autoVerify?: boolean (accepted and ignored: the GUI never auto-verifies a preview),
 *     configurations: [{ name,
 *       runtimeExecutable + runtimeArgs?: string[]   OR   program + args?: string[]  (= node <program> ...args)
 *         OR neither, only with `url` (an attach entry: nothing runs, the list just opens the preview there),
 *       port?: number (3000 for a command without port or url), autoPort?: boolean (busy port -> a free one, default true),
 *       url?: origin of localhost / *.localhost / 127.0.0.1 / [::1], cwd?: relative folder inside the session folder
 *       (may start with ${workspaceFolder}), env?: { NAME: string } }] }
 * Differences from Desktop are in DECISIONS.md: a url outside this machine is refused, autoVerify does nothing.
 */
const { LaunchError, fail, isPlain, text, checkArgs, checkPort, checkAutoPort, checkCwd, checkProgram, checkEnv } = require('./launch-fields');
const { checkUrl } = require('./launch-url');

const TOP_KEYS = ['version', 'autoVerify', 'configurations'];
const ENTRY_KEYS = ['name', 'runtimeExecutable', 'runtimeArgs', 'program', 'args', 'port', 'autoPort', 'url', 'cwd', 'env'];
const ATTACH_KEYS = ['name', 'url', 'port'];
const MAX_CONFIGURATIONS = 20;
const DEFAULT_PORT = 3000;
// The executable may go through cmd.exe (a .cmd shim, spawn-utils.js): none of its special characters, no quotes, no %.
const EXECUTABLE = /^[\w\-.:\\/ @+~]+$/;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function onlyKeys(object, allowed, where, what = 'נתמכים') {
  const extra = Object.keys(object).find(key => !allowed.includes(key));
  if (extra !== undefined) fail(`${where}: שדה לא נתמך "${extra}" (${what}: ${allowed.join(', ')})`);
}

/** The command fields are consistent: one of runtimeExecutable / program, and each args list next to its own. */
function checkKind(entry, where) {
  const { runtimeExecutable, program, runtimeArgs, args } = entry;
  const attach = runtimeExecutable === undefined && program === undefined;
  if (attach && entry.url === undefined) fail(`${where}: חסר runtimeExecutable או program (או רק url, להתחברות לשרת שכבר רץ)`);
  if (attach) onlyKeys(entry, ATTACH_KEYS, where, 'בהגדרה בלי פקודה נתמכים');
  if (runtimeExecutable !== undefined && program !== undefined) fail(`${where}: רק אחד מ-runtimeExecutable ו-program`);
  if (runtimeArgs !== undefined && runtimeExecutable === undefined) fail(`${where}.runtimeArgs נתמך רק עם runtimeExecutable (עם program משתמשים ב-args)`);
  if (args !== undefined && program === undefined) fail(`${where}.args נתמך רק עם program (עם runtimeExecutable משתמשים ב-runtimeArgs)`);
  return attach;
}

/** @returns {{port:number, url:string}} the url's port must equal `port` when both are given; 3000 when neither is */
function checkAddress(entry, where, guiPort) {
  const local = checkUrl(entry.url, where);
  const given = checkPort(entry.port, where);
  if (local && given !== null && given !== local.port) fail(`${where}: הפורט ב-url (${local.port}) שונה מ-port (${given})`);
  const port = given ?? local?.port ?? DEFAULT_PORT;
  for (const used of [port, local?.port]) if (used === guiPort) fail(`${where}: הפורט ${guiPort} הוא הפורט של הממשק עצמו`);
  return { port, url: local?.url || `http://localhost:${port}/` };
}

function checkEntry(entry, index, root, guiPort) {
  const where = `configurations[${index}]`;
  if (!isPlain(entry)) fail(`${where} חייב להיות אובייקט`);
  onlyKeys(entry, ENTRY_KEYS, where);
  const name = text(entry.name, `${where}.name`, 100).trim();
  const attach = checkKind(entry, where);
  const { port, url } = checkAddress(entry, where, guiPort);
  if (attach) return { name, executable: null, args: [], port, autoPort: false, url, cwd: root, env: {}, attach };
  const cwd = checkCwd(entry.cwd, root, where);
  const script = entry.program !== undefined;
  const executable = script ? 'node' : text(entry.runtimeExecutable, `${where}.runtimeExecutable`, 1000);
  if (!EXECUTABLE.test(executable)) fail(`${where}.runtimeExecutable מכיל תווים לא נתמכים (מרכאות, %, &, | וכו')`);
  if (/^[\\/]{2}/.test(executable)) fail(`${where}.runtimeExecutable בנתיב רשת (\\\\שרת\\...); רק תוכנות מהמחשב הזה`);
  const args = script ? [checkProgram(entry.program, cwd, root, where), ...checkArgs(entry.args, where, 'args')] : checkArgs(entry.runtimeArgs, where, 'runtimeArgs');
  return { name, executable, args, port, autoPort: checkAutoPort(entry.autoPort, where), url, cwd, env: checkEnv(entry.env, where), attach };
}

/**
 * @param {unknown} raw the parsed JSON @param {string} root the session folder's real path @param {number} guiPort
 * @returns {{name:string, executable:string|null, args:string[], port:number, autoPort:boolean, url:string, cwd:string,
 *   env:object, attach:boolean}[]} `args` of a `program` entry starts with the script's real path; `attach`: no command
 * @throws {LaunchError} with a Hebrew reason
 */
function validateLaunch(raw, root, guiPort) {
  if (!isPlain(raw)) fail('הקובץ חייב להכיל אובייקט JSON');
  onlyKeys(raw, TOP_KEYS, 'launch.json');
  if (own(raw, 'autoVerify') && typeof raw.autoVerify !== 'boolean') fail('autoVerify חייב להיות true או false');
  if (!own(raw, 'version') || typeof raw.version !== 'string' || !raw.version.trim()) fail('חסר "version" (מחרוזת, למשל "0.0.1")');
  if (!Array.isArray(raw.configurations)) fail('"configurations" חייב להיות רשימה');
  if (raw.configurations.length > MAX_CONFIGURATIONS) fail(`עד ${MAX_CONFIGURATIONS} הגדרות`);
  const list = raw.configurations.map((entry, index) => checkEntry(entry, index, root, guiPort));
  const names = new Set();
  for (const { name } of list) { if (names.has(name)) fail(`השם "${name}" מופיע פעמיים`); names.add(name); }
  return list;
}

module.exports = { validateLaunch, LaunchError };
