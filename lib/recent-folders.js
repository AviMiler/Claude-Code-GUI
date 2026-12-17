/**
 * The welcome page's recent project folders, kept in the data folder (`recent-folders.json`: { version: 1, folders })
 * so they survive a restart and do not depend on the browser's storage (a fresh app window, another port or a cleared
 * profile used to lose them). GET returns the list; PUT { folders } replaces it (cleaned: strings, unique, capped).
 */
const fs = require('fs');
const path = require('path');
const { writeFileSafe, readFileSafe } = require('./safe-file');
const store = require('./session-store');
const { httpError } = require('./http-utils');

const MAX_RECENT = 5;
const fileOf = () => path.join(store.DATA_DIR, 'recent-folders.json');

/** @param {unknown} list @returns {string[]} */
function clean(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter(item => typeof item === 'string' && item.trim() && item.length < 1000))].slice(0, MAX_RECENT);
}

function read() {
  const parse = text => {
    const saved = JSON.parse(text);
    if (!Array.isArray(saved?.folders)) throw new Error('not a recent-folders file');
    return saved;
  };
  return clean(readFileSafe(fileOf(), parse).value?.folders);
}

function write(list) {
  const folders = clean(list);
  try {
    fs.mkdirSync(store.DATA_DIR, { recursive: true });
    writeFileSafe(fileOf(), JSON.stringify({ version: 1, folders }), { backup: 'sibling' });
  } catch (error) { throw httpError(500, `לא ניתן לשמור את התיקיות האחרונות: ${error.message}`); }
  return folders;
}

const RECENT_FOLDERS_ROUTES = [
  { method: 'GET', pattern: /^\/api\/recent-folders$/, handler: () => ({ folders: read() }) },
  { method: 'PUT', pattern: /^\/api\/recent-folders$/, handler: async ({ body }) => {
    const { folders } = await body();
    if (!Array.isArray(folders)) throw httpError(400, 'folders חייב להיות רשימה');
    return { folders: write(folders) };
  } },
];

module.exports = { RECENT_FOLDERS_ROUTES, read, write, clean };
