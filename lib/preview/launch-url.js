/**
 * The `url` field of a `.claude/launch.json` entry: an http(s) ORIGIN of this machine (`localhost`, `*.localhost`,
 * `127.0.0.1`, `[::1]`; no credentials, no path, query or fragment). Other hosts are refused on purpose: Desktop asks the
 * user to approve a site, this GUI has no such prompt and runs on a closed network (DECISIONS.md).
 */
const { fail, text } = require('./launch-fields');

// localhost, or any number of plain ASCII labels before it; the exact spellings only (no trailing dot, no 127.1, no %-escapes)
const LOCAL_HOST = /^(?:localhost|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+localhost|127\.0\.0\.1|\[::1\])$/;
const HEAD = /^(https?):\/\/(\[[^\]]*\]|[^/?#:@]*)(?::(\d{1,5}))?([\s\S]*)$/i;

/**
 * @param {unknown} value the field @param {string} where for the message
 * @returns {{url:string, port:number}|null} the normalized origin (with a trailing slash) and its port; null when unset
 */
function checkUrl(value, where) {
  if (value === undefined) return null;
  text(value, `${where}.url`, 2048);
  const head = value.match(HEAD);
  if (!head || !LOCAL_HOST.test(head[2].toLowerCase())) {
    fail(`${where}.url: רק כתובת http(s) של המחשב הזה (localhost, *.localhost, 127.0.0.1 או [::1]). כתובת מחוץ למחשב נדחית בכוונה: הרשת סגורה ובממשק אין אישור אתרים כמו ב-Desktop`);
  }
  if (head[4] !== '' && head[4] !== '/') fail(`${where}.url: הכתובת חייבת להיות מקור בלבד, בלי נתיב, שאילתה או #`);
  let url = null;
  try { url = new URL(value); } catch { /* refused below */ }
  const port = url && Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (!url || url.hostname !== head[2].toLowerCase() || url.username || url.password || !(port >= 1)) fail(`${where}.url: כתובת לא תקינה`);
  return { url: url.href, port };
}

module.exports = { checkUrl };
