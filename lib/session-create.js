/**
 * Creating sessions: createSession (stores and announces one; import, fork, welcome page), startSession (POST /api/sessions,
 * optionally in its own git worktree) and forkSession (a new session that continues a conversation). Used by session-service.js.
 */
const path = require('path');
const store = require('./session-store');
const runtime = require('./session-runtime');
const { httpError } = require('./http-utils');
const chatFolder = require('./chat-folder');
const { createWorktree } = require('./git/worktree');
const { DEFAULT_MODE, requireSession, withItems, publish, requireFolder, startMode } = require('./session-common');
const cliSync = require('./session-cli-sync');
const { checkText, copiedOptions } = require('./session-options');

/**
 * Stores and announces a session. `worktree` comes only from the server itself (startSession, a fork), never from a
 * request: its path is what deleting the session may remove. A mode its `options` (safeMode, restricted) refuse starts as "default".
 * @returns {object} the new session (with items). Throws 400 if the folder does not exist.
 */
function createSession({ name, named = false, cwd, mode, model, effort, fallbackModel, claudeSessionId, forkPending, history, worktree = null, options, chat = false }, config) {
  const folder = chat ? chatFolder.ensureChatFolder() : requireFolder(cwd || config.defaultCwd); // a chat's folder is never taken from a request
  const session = store.create({
    name: name || (chat ? chatFolder.CHAT_NAME : path.basename(worktree?.source || folder) || folder), named, chat: chat === true, cwd: folder, mode: startMode(mode || DEFAULT_MODE, options),
    model: model || '', effort: effort || '', fallbackModel: fallbackModel || '', claudeSessionId: claudeSessionId || null,
    forkPending: Boolean(forkPending), history, worktree, options,
  });
  if (!claudeSessionId) runtime.adoptSpare(session, config); // a process warmed while the first message was typed
  cliSync.refresh(session.id); // a conversation it continues (import, fork) is shown from the CLI's file
  publish(session);
  return withItems(session);
}

/**
 * POST /api/sessions: a new session from the welcome page. `worktree: true` first gives it its own git worktree
 * (lib/git/worktree.js) and runs it there; if that fails, no session is created.
 * @returns {Promise<object>} the session; `notice` when the chosen subfolder is not in the worktree
 */
async function startSession({ name, cwd, mode, model: rawModel, effort: rawEffort, worktree, chat }, config) {
  if (chat === true) { // no project: always the shared chats folder, never a worktree
    chatFolder.refuseWorktree(worktree);
    return createSession({ name, chat: true, mode, model: checkText('model', rawModel), effort: checkText('effort', rawEffort) }, config);
  }
  const folder = requireFolder(cwd || config.defaultCwd), model = checkText('model', rawModel), effort = checkText('effort', rawEffort);
  if (worktree !== true) return createSession({ name, cwd: folder, mode, model, effort }, config);
  const made = await createWorktree({ cwd: folder }).catch(error => { throw httpError(400, error.message); });
  const session = createSession({ name, cwd: made.cwd, mode, model, effort, worktree: made.worktree }, config);
  return made.subfolderMissing ? { ...session, notice: 'תת-התיקייה שנבחרה אינה ב-commit, ולכן הסשן נפתח בתיקייה הראשית של ה-worktree.' } : session;
}

/**
 * A new session that continues the conversation from the same point (like /fork, /branch): the CLI copies it
 * (--fork-session, same line uuids), so the GUI's own items and how it showed its messages carry over as they are.
 */
function forkSession(id, config) {
  const source = requireSession(id);
  if (!source.claudeSessionId) throw httpError(400, 'אין עדיין שיחה לפצל. שלח הודעה קודם.');
  const divider = { anchors: source.anchors || [], item: { kind: 'divider', text: 'ענף חדש מכאן' } };
  const fork = createSession({
    name: `${source.name} (ענף)`, named: true, cwd: source.cwd, mode: source.mode, model: source.model, effort: source.effort, fallbackModel: source.fallbackModel, options: copiedOptions(source),
    claudeSessionId: source.claudeSessionId, forkPending: true, worktree: source.worktree || null, chat: source.chat === true, // works in the same worktree / chats folder
    history: { conversations: [...(source.conversations || [])], extras: [...(source.extras || []), divider], sent: { ...source.sent }, anchors: source.anchors || [] },
  }, config);
  // The limits (safe mode, restricted) refused the source's mode: said, not silent.
  return fork.mode === source.mode ? fork : { ...fork, notice: `מצב ההרשאות הוחלף ל-${fork.mode} כי הסשן מוגבל או במצב בטוח.` };
}

module.exports = { createSession, startSession, forkSession };
