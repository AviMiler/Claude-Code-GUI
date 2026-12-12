/**
 * GET / PUT /api/app-config: the GUI's own config.json as text, so it can be edited from the settings modal.
 * GET -> { path, exists, content, canRestart }. PUT { content } validates the text (JSON, an object, a usable port) and saves it
 * atomically; the running server keeps the values it loaded at startup, so the answer says a restart is needed. POST /restart restarts the desktop program (Electron only).
 */
const fs = require('fs');
const { CONFIG_PATH, parseConfigText } = require('../config');
const { writeFileSafe } = require('../safe-file');
const { httpError } = require('../http-utils');

/** @param {string} text @returns {object} the parsed config; throws an httpError(400) with the reason */
function validateConfigText(text) {
  let parsed;
  try { parsed = parseConfigText(text); } catch (error) { throw httpError(400, `JSON לא תקין: ${error.message}`); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw httpError(400, 'config.json חייב להיות אובייקט JSON ({ ... })');
  if ('port' in parsed && !(Number.isInteger(parsed.port) && parsed.port >= 1 && parsed.port <= 65535)) throw httpError(400, 'port חייב להיות מספר שלם בין 1 ל-65535');
  if ('env' in parsed && (!parsed.env || typeof parsed.env !== 'object' || Array.isArray(parsed.env))) throw httpError(400, 'env חייב להיות אובייקט של שם: ערך');
  return parsed;
}

const APP_CONFIG_ROUTES = [
  { method: 'GET', pattern: /^\/api\/app-config$/, handler: () => {
    const canRestart = typeof globalThis.claudeGuiRestart === 'function';
    try { return { path: CONFIG_PATH, exists: true, canRestart, content: fs.readFileSync(CONFIG_PATH, 'utf8') }; } catch (error) {
      if (error.code === 'ENOENT') return { path: CONFIG_PATH, exists: false, canRestart, content: '' };
      throw httpError(500, `לא ניתן לקרוא את ${CONFIG_PATH}: ${error.message}`);
    }
  } },
  { method: 'PUT', pattern: /^\/api\/app-config$/, handler: async ({ body }) => {
    const { content } = await body();
    if (typeof content !== 'string') throw httpError(400, 'content חייב להיות טקסט');
    validateConfigText(content);
    try { writeFileSafe(CONFIG_PATH, content.endsWith('\n') ? content : `${content}\n`); } catch (error) {
      throw httpError(500, `לא ניתן לשמור את ${CONFIG_PATH}: ${error.message}`);
    }
    return { ok: true, path: CONFIG_PATH, restartRequired: true, canRestart: typeof globalThis.claudeGuiRestart === 'function' };
  } },
  // Only inside the desktop program (desktop/main.js sets claudeGuiRestart); the browser/node run has nothing to restart with.
  { method: 'POST', pattern: /^\/api\/app-config\/restart$/, handler: () => {
    if (typeof globalThis.claudeGuiRestart !== 'function') throw httpError(501, 'הפעלה מחדש אוטומטית זמינה רק בתוכנת שולחן העבודה');
    setTimeout(() => globalThis.claudeGuiRestart(), 200);
    return { ok: true };
  } },
];

module.exports = { APP_CONFIG_ROUTES, validateConfigText };
