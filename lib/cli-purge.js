/**
 * `claude purge <path>`: deletes a project's transcripts, tasks and file history from this computer, no undo. The browser sends
 * only a folder (plus --dry-run to list, --yes after the person confirmed): never --all, --interactive or a folder the GUI does not know.
 */
const fs = require('fs');
const path = require('path');
const { httpError } = require('./http-utils');
const { knownFolder } = require('./known-folders');
const { needsShell } = require('./spawn-utils');

const OPTIONS = ['--dry-run', '--yes'];

/**
 * @param {string[]} args starting with 'purge' @param {object} config
 * @returns {string[]} the argument list to run: ['purge', ...flags, absolutePath]
 * @throws {Error} 400 for an option other than --dry-run / --yes, no folder or several, a folder that is missing, or one the GUI does not know
 */
function checkPurge(args, config) {
  const rest = args.slice(1);
  const flags = rest.filter(arg => arg.startsWith('-'));
  const paths = rest.filter(arg => !arg.startsWith('-'));
  const bad = flags.find(flag => !OPTIONS.includes(flag));
  if (bad) throw httpError(400, `אפשרות לא מותרת ב-purge: ${bad}`);
  if (flags.includes('--dry-run') && flags.includes('--yes')) throw httpError(400, 'purge: --dry-run ו---yes לא יחד (--yes מוחק באמת)');
  if (paths.length !== 1) throw httpError(400, 'purge דורש תיקיית פרויקט אחת');
  const folder = paths[0].trim();
  if (!path.isAbsolute(folder)) throw httpError(400, 'נתיב הפרויקט חייב להיות מלא');
  if (needsShell(config.claudePath) && /[%!]/.test(folder)) throw httpError(400, 'נתיב עם % או ! לא נתמך כש-claudePath הוא קובץ .cmd');
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw httpError(400, `התיקייה לא קיימת: ${folder}`);
  knownFolder(config, folder); // 400 for a missing folder, 403 for one the GUI does not know (default, a session's, or chosen in the folder picker)
  return ['purge', ...[...new Set(flags)], path.resolve(folder)];
}

module.exports = { checkPurge };
