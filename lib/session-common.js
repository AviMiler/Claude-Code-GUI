/** What the session modules share: the store's session as the browser gets it, live events, and input checks. */
const fs = require('fs');
const store = require('./session-store');
const runtime = require('./session-runtime');
const { broadcast } = require('./event-hub');
const { httpError } = require('./http-utils');
const tasks = require('./task-tracker');
const { modeRefusal, assertModeAllowed } = require('./session-safe-mode');
const { verifying } = require('./verify/verify-state');
const modelGate = require('./model-gate/gate-state');
const lastEvent = require('./stall/last-event');
const { revOf } = require('./sync/item-revision');
const { turnOutcome } = require('./sync/turn-outcome');
const { stampNow } = require('./sync/item-time');
const { completionReset } = require('./sidebar-groups/session-flags');
const keepAwake = require('./keep-awake');

const VALID_MODES = ['default', 'acceptEdits', 'plan', 'bypassPermissions', 'auto', 'dontAsk'];
const DEFAULT_MODE = 'acceptEdits';
// Older CLIs (e.g. 2.1.246) answer an unknown control request with an error like this.
const UNSUPPORTED_REQUEST = /unsupported|not supported|unknown (control )?request/i;

/** Session without its (large) item list and what it is built from, plus live runtime facts. */
function toMeta(session) {
  const { items, extras, sent, anchors, historyStamp, ...meta } = session;
  return {
    ...meta, pendingPermissions: runtime.pendingFor(session.id), tasks: tasks.list(session.id), verifying: verifying(session.id),
    modelWait: modelGate.waitOf(session.id), lastEventAt: lastEvent.at(session.id), // model-gate/, stall/
  };
}
/** With its items and their revision (sync/item-revision.js), which a browser sends back to fetch only what is new. */
const withItems = session => ({ ...toMeta(session), items: session.items, itemsRev: revOf(session.id) });
const publish = session => broadcast({ type: 'session', session: toMeta(session) });

/** Shows an item now. One that comes from the CLI's conversation needs nothing more: the file holds it. */
function pushItem(sessionId, item) {
  store.addItem(sessionId, stampNow(item)); // a message's time until the file is read again (sync/item-time.js)
  // index + rev: a browser that sees a gap or another revision fetches what it missed (public/js/sync/item-sync.js).
  broadcast({ type: 'item', sessionId, item, index: store.get(sessionId).items.length - 1, rev: revOf(sessionId) });
}

/**
 * Shows an item the CLI's conversation does not hold (a turn's result, a notice, an error, a divider, `!` output) and
 * keeps it, placed after the CLI lines known now (`anchors`), so it stays when the history is built again.
 */
function pushExtra(sessionId, item) {
  const session = store.get(sessionId);
  store.update(sessionId, { extras: [...(session.extras || []), { anchors: session.anchors || [], item }] });
  pushItem(sessionId, item);
}

function setStatus(sessionId, status) {
  if (!store.get(sessionId) || store.get(sessionId).status === status) return;
  const reset = completionReset(store.get(sessionId), status); // a new turn: no longer completed (sidebar-groups/)
  store.update(sessionId, { status, ...reset });
  if (reset) publish(store.get(sessionId));
  keepAwake.refresh(); // the machine stays awake while a session runs (lib/keep-awake/)
  if (status === 'idle') modelGate.release(sessionId); // every turn end (real end, Stop, crash, failed start) frees the model slot
  // outcome: for notifications in a browser that holds no items of this session (lazy loading).
  broadcast({ type: 'status', sessionId, status, ...(status === 'idle' && { outcome: turnOutcome(store.get(sessionId).items) }) });
}

function requireSession(id) {
  const session = store.get(id);
  if (!session) throw httpError(404, 'הסשן לא נמצא');
  return session;
}

/**
 * @param {string} mode @param {{safeMode?:boolean, restricted?:boolean}} [limits] the session (or the values a request gives it)
 * @returns {string} the mode ("manual" is "default"). Throws 400 for an unknown mode or one the limits refuse (session-safe-mode.js).
 */
function requireMode(mode, limits) {
  const normalized = mode === 'manual' ? 'default' : mode;
  if (!VALID_MODES.includes(normalized)) throw httpError(400, 'מצב הרשאות לא מוכר');
  assertModeAllowed(normalized, limits);
  return normalized;
}

/** The mode a NEW session starts in: one its limits refuse (a fork of a session the CLI moved to bypassPermissions) becomes "default". */
function startMode(mode, limits) {
  const normalized = requireMode(mode);
  return modeRefusal(normalized, limits) ? 'default' : normalized;
}

/**
 * A session whose folder is gone (an archived session's worktree that archiving removed) must not start a CLI: the
 * failed start would end up in its transcript as a wrong "check claudePath" error.
 */
function requireRunnable(session) {
  if (fs.existsSync(session.cwd)) return session;
  throw httpError(409, session.archived ? 'הסשן בארכיון ותיקיית ה-worktree שלו הוסרה. שחזר אותו מהארכיון כדי להמשיך.'
    : `תיקיית הסשן לא קיימת: ${session.cwd}`);
}

function requireFolder(folder) {
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    throw httpError(400, `התיקייה לא קיימת: ${folder}`);
  }
  return folder;
}

module.exports = {
  VALID_MODES, DEFAULT_MODE, UNSUPPORTED_REQUEST, toMeta, withItems, publish, pushItem, pushExtra, setStatus, requireSession, requireRunnable, requireMode, startMode, requireFolder,
};
