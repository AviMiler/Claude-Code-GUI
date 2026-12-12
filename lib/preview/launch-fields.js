/**
 * Checks of the single fields of a `.claude/launch.json` entry (used by launch-validate.js): text, argument lists, port,
 * autoPort, the working folder (with `${workspaceFolder}`), the script of `program` and the `env` object. Every check
 * throws a LaunchError with a Hebrew reason; none of them runs or resolves a program.
 */
const fs = require('fs');
const path = require('path');
const { isInside } = require('../files/safe-path');

const MAX_ARGS = 100;
const MAX_ARG_CHARS = 4000;
const MAX_ENV = 50;
// C0 / C1 controls, line and paragraph separators, and bidi marks / embeddings / isolates: they can make the
// confirmation show something other than what runs (a reordered or hidden part of a command).
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\u00ad\u200b-\u200d\u2060\ufeff]/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const WORKSPACE = /^\$\{workspaceFolder\}(?:[\\/]+|$)/; // the only variable: the session folder, at the start of `cwd`

/** A validation failure: a Hebrew message. */
class LaunchError extends Error {}
const fail = message => { throw new LaunchError(message); };
const isPlain = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function text(value, where, max = 200) {
  if (typeof value !== 'string' || !value.trim()) fail(`${where} חייב להיות טקסט לא ריק`);
  if (value.length > max) fail(`${where} ארוך מדי (עד ${max} תווים)`);
  if (CONTROL.test(value)) fail(`${where} מכיל תווי בקרה`);
  return value;
}

/** @param {string} field `runtimeArgs` or `args` (for the message) */
function checkArgs(value, where, field) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ARGS) fail(`${where}.${field} חייב להיות רשימה של עד ${MAX_ARGS} מחרוזות`);
  return value.map((arg, index) => {
    if (typeof arg !== 'string' || arg.length > MAX_ARG_CHARS || CONTROL.test(arg)) fail(`${where}.${field}[${index}] חייב להיות מחרוזת בלי תווי בקרה`);
    // cmd.exe expands %NAME% even inside quotes (spawn-utils.js); refused everywhere so the file means the same on every system
    if (arg.includes('%')) fail(`${where}.${field}[${index}]: התו % לא נתמך`);
    return arg;
  });
}

function checkPort(value, where) {
  if (value === undefined) return null;
  if (!Number.isInteger(value) || value < 1 || value > 65535) fail(`${where}.port חייב להיות מספר שלם בין 1 ל-65535`);
  return value;
}

/** @returns {boolean} true when unset: a busy port is then replaced by a free one */
function checkAutoPort(value, where) {
  if (value === undefined) return true;
  if (typeof value !== 'boolean') fail(`${where}.autoPort חייב להיות true או false`);
  return value;
}

/** A relative path inside the session folder, as a real path (`what` names the field in the message). */
function relativeInside(value, base, root, where, what) {
  text(value, `${where}.${what}`, 1000);
  if (path.isAbsolute(value) || /^[a-z]:/i.test(value) || value.includes(':')) fail(`${where}.${what} חייב להיות נתיב יחסי בתוך תיקיית הסשן`);
  let real = null;
  try { real = fs.realpathSync.native(path.resolve(base, value)); } catch { fail(`${where}.${what}: הנתיב לא קיים`); }
  if (!isInside(real, root)) fail(`${where}.${what} יוצא מתיקיית הסשן`);
  return real;
}

/** @returns {string} the real path of the working folder, inside the session folder; `${workspaceFolder}` is the folder itself */
function checkCwd(value, root, where) {
  if (value === undefined) return root;
  const relative = typeof value === 'string' && WORKSPACE.test(value) ? value.replace(WORKSPACE, '') || '.' : value;
  if (typeof relative === 'string' && relative.includes('${')) fail(`${where}.cwd: רק \${workspaceFolder} בתחילת הנתיב נתמך כמשתנה`);
  const real = relativeInside(relative, root, root, where, 'cwd');
  if (!fs.statSync(real).isDirectory()) fail(`${where}.cwd אינו תיקייה`);
  return real;
}

/** @returns {string} the real path of the script `node` runs, relative to the working folder, a file inside the session folder */
function checkProgram(value, cwd, root, where) {
  const real = relativeInside(value, cwd, root, where, 'program');
  if (!fs.statSync(real).isFile()) fail(`${where}.program אינו קובץ`);
  if (real.includes('%')) fail(`${where}.program: התו % בנתיב לא נתמך`);
  return real;
}

function checkEnv(value, where) {
  if (value === undefined) return {};
  if (!isPlain(value)) fail(`${where}.env חייב להיות אובייקט של שם -> ערך`);
  const keys = Object.keys(value);
  if (keys.length > MAX_ENV) fail(`${where}.env: עד ${MAX_ENV} משתנים`);
  const env = Object.create(null);
  for (const key of keys) {
    if (!ENV_NAME.test(key)) fail(`${where}.env: שם משתנה לא תקין "${key}"`);
    if (typeof value[key] !== 'string' || value[key].length > MAX_ARG_CHARS || CONTROL.test(value[key])) fail(`${where}.env.${key} חייב להיות מחרוזת בלי תווי בקרה`);
    env[key] = value[key];
  }
  return env;
}

module.exports = { LaunchError, fail, isPlain, text, checkArgs, checkPort, checkAutoPort, checkCwd, checkProgram, checkEnv };
