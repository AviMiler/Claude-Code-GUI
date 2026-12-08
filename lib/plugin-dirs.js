/**
 * Per-session plugin folders (`--plugin-dir`): a folder or a .zip the user names. A plugin is code (commands, hooks, MCP servers)
 * that runs inside Claude Code, so the check is strict: an absolute path that exists, one argv item each, no characters
 * cmd.exe or the CLI could read differently (see spawn-utils.quoteForCmd: "%" is refused there, `"` is doubled).
 */
const fs = require('fs');
const path = require('path');
const { httpError } = require('./http-utils');

const MAX_DIRS = 20;
const MAX_LENGTH = 500;
// % and ! expand in cmd.exe even inside quotes; " would end the quoting; control characters never belong in a path.
const BAD_CHARS = /[%!"\u0000-\u001f\u007f]/;
const key = file => (process.platform === 'win32' ? file.toLowerCase() : file);

/** @returns {string|null} why the text is not a safe plugin path (no disk access), or null. */
function pathProblem(text) {
  if (typeof text !== 'string' || !text.trim()) return 'נתיב ריק';
  if (text.length > MAX_LENGTH) return 'הנתיב ארוך מדי';
  if (BAD_CHARS.test(text)) return 'הנתיב מכיל תווים אסורים (% ! " או תווי בקרה)';
  if (/^[\\/]{2}/.test(text)) return 'נתיב רשת (UNC) לא נתמך: הוריד את הפלאגין למחשב';
  if (!path.isAbsolute(text)) return 'הנתיב חייב להיות מלא (מתחיל בכונן או ב-/)';
  return null;
}

/**
 * @param {unknown} value the request's list @param {string[]} [kept] entries already stored: not required to exist again, so one deleted folder never blocks removing another @returns {string[]} the resolved paths, without duplicates
 * @throws {Error} 400 for a non-list, a path that is unsafe or missing, or a file that is not a .zip
 * @example checkPluginDirs(['C:\\plugins\\mine', 'C:\\plugins\\pack.zip'])
 */
function checkPluginDirs(value, kept = []) {
  if (!Array.isArray(value)) throw httpError(400, 'רשימת פלאגינים לא תקינה');
  if (value.length > MAX_DIRS) throw httpError(400, `יותר מדי פלאגינים (עד ${MAX_DIRS})`);
  const seen = new Set(), result = [];
  for (const raw of value) {
    const text = typeof raw === 'string' ? raw.trim() : raw;
    const problem = pathProblem(text);
    if (problem) throw httpError(400, `${problem}: ${String(raw).slice(0, 120)}`);
    const resolved = path.resolve(text);
    if (/[\\/]$/.test(resolved)) throw httpError(400, `לא ניתן להשתמש בשורש כונן כפלאגין: ${resolved}`); // a trailing backslash breaks cmd.exe quoting
    if (kept.some(item => key(item) === key(resolved))) { if (!seen.has(key(resolved))) { seen.add(key(resolved)); result.push(resolved); } continue; }
    let stat;
    try { stat = fs.statSync(resolved); } catch { throw httpError(400, `הנתיב לא קיים: ${resolved}`); }
    if (stat.isFile() && !/\.zip$/i.test(resolved)) throw httpError(400, `קובץ פלאגין חייב להיות .zip: ${resolved}`);
    if (!stat.isFile() && !stat.isDirectory()) throw httpError(400, `הנתיב אינו תיקייה או קובץ zip: ${resolved}`);
    if (!seen.has(key(resolved))) { seen.add(key(resolved)); result.push(resolved); }
  }
  return result;
}

/** Defence at start-up for a stored list (the sessions file can be edited by hand): the syntax check only, never a silent fix. */
const startupDirs = list => (Array.isArray(list) ? list : []).filter(item => typeof item === 'string' && !pathProblem(item));

module.exports = { checkPluginDirs, startupDirs, pathProblem, MAX_DIRS };
