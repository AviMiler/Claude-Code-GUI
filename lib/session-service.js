/**
 * Business logic: glues the session store, the live CLI runtime and the event hub together. Messages and the queue
 * are session-messages.js; creating sessions is session-create.js; deleting them is session-delete.js; the shared
 * helpers are session-common.js.
 */
const store = require('./session-store');
const runtime = require('./session-runtime');
const { httpError } = require('./http-utils');
const { DEFAULT_MODE, toMeta, publish, pushExtra, requireSession, requireRunnable, requireMode, requireFolder } = require('./session-common');
const messages = require('./session-messages');
const { createSession, startSession, forkSession } = require('./session-create');
const { deleteSession, sweepAttachments } = require('./session-delete');
const { textChanges, checkText } = require('./session-options');
const shellContext = require('./terminal/shell-context');
const cliSync = require('./session-cli-sync');

const chatFolder = require('./chat-folder'); const { SETTING_KEYS } = require('./session-setting-keys');

require('./session-events'); // what the live CLI reports goes to the store and the browsers

/** Renames or changes settings. Settings reach a running CLI live when possible, otherwise on its next start. */
async function updateSession(id, patch, config) {
  const current = requireSession(id);
  const changes = {};
  if (typeof patch.name === 'string' && patch.name.trim()) Object.assign(changes, { name: patch.name.trim(), named: true });
  // the limits the session will have after this patch: safe mode refuses modes that approve by itself, restricted refuses bypassPermissions
  if (patch.mode !== undefined) changes.mode = requireMode(patch.mode, { safeMode: patch.safeMode ?? current.safeMode, restricted: patch.restricted ?? current.restricted });
  Object.assign(changes, require('./sidebar-groups').sidebarChanges(patch, current)); // sidebar fields, not CLI settings (sidebar-groups/)
  Object.assign(changes, textChanges(patch, current, config));
  if (Array.isArray(patch.addDirs)) changes.addDirs = patch.addDirs.map(dir => requireFolder(String(dir).trim()));
  const session = store.update(id, changes);
  publish(session);
  if (changes.name) await cliSync.pushName(id); // so `claude --resume` lists it under the same name
  const settingsChanged = Object.fromEntries(Object.entries(changes).filter(([key]) => SETTING_KEYS.includes(key)));
  if (Object.keys(settingsChanged).length) await runtime.applySettings(session, settingsChanged, config);
  return toMeta(session);
}

/**
 * Starts the CLI while the user types, so sending does not wait for its startup.
 * @param {{sessionId?:string, cwd?:string, mode?:string, model?:string, effort?:string}} target
 */
function warm(target, config) {
  const started = target.sessionId
    ? runtime.prewarm(requireRunnable(requireSession(target.sessionId)), config)
    : runtime.prewarmNew({
      cwd: target.chat === true ? chatFolder.ensureChatFolder() : requireFolder(target.cwd || config.defaultCwd), mode: requireMode(target.mode || DEFAULT_MODE),
      model: checkText('model', target.model), effort: checkText('effort', target.effort),
    }, config);
  started.catch(error => console.error('[session-service] warm-up failed:', error.message));
}

/**
 * Starts a new CLI conversation in the same session (like /clear); the old one stays resumable, and stays shown above
 * the new one (from its file).
 */
function clearConversation(id) {
  const session = requireSession(id);
  if (session.status === 'running') throw httpError(409, 'הסשן עדיין רץ');
  runtime.close(id);
  shellContext.clear(id); // commands waiting to be told to Claude belong to the cleared conversation
  const conversations = [...(session.conversations || []), ...(session.claudeSessionId && !session.forkPending ? [session.claudeSessionId] : [])];
  publish(store.update(id, { claudeSessionId: null, forkPending: false, resumeAt: null, conversations }));
  pushExtra(id, { kind: 'divider', text: 'שיחה חדשה – ההקשר נוקה', cleared: true }); // `cleared`: the Plan pane starts over here
}

function answerPermission(id, requestId, answer) {
  const session = requireSession(id); if (answer?.setMode) requireMode(answer.setMode, session); // a mode the session refuses (safe mode, restricted) never reaches the CLI
  const prompt = runtime.answerPermission(id, requestId, answer || {});
  if (!prompt) throw httpError(404, 'בקשת ההרשאה כבר לא ממתינה');
  if (answer.setMode) publish(store.update(id, { mode: requireMode(answer.setMode, store.get(id)) }));
  return { ok: true };
}

module.exports = {
  createSession, startSession, updateSession, deleteSession, sweepAttachments, warm, clearConversation, forkSession, answerPermission, requireSession,
  sendMessage: messages.sendMessage, stopSession: messages.stopSession, removeQueued: messages.removeQueued,
  resumeQueue: messages.resumeQueue,
  /** All sessions' metadata (no items: those load per session), each as its CLI conversation is now. */
  listSessions() {
    cliSync.refreshAll();
    return store.list().map(toMeta);
  },
};
