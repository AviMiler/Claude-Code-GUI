/**
 * Deleting a session (its process, its runs, its stored files, and optionally its worktree folder) and sweeping the
 * image and file attachments that no session refers to any more. Used by session-service.js.
 */
const store = require('./session-store');
const runtime = require('./session-runtime');
const { broadcast } = require('./event-hub');
const images = require('./images');
const uploads = require('./uploads');
const tasks = require('./task-tracker');
const { removeWorktree } = require('./git/worktree-remove');
const { requireSession } = require('./session-common');
const { removePromptFile } = require('./session-prompt');
const { stopRun } = require('./terminal/shell-runs');
const { stopCheck } = require('./verify/verify-runs');
const { stopSessionDevServers } = require('./preview/dev-servers');
const modelGate = require('./model-gate/gate-state');
const { forget: forgetRevision } = require('./sync/item-revision');

/** Ids of images / files some message (shown, sent, kept by the GUI or queued) of a session refers to. */
const idsOf = (session, key) => [...session.items, ...Object.values(session.sent || {}), ...(session.extras || []).map(extra => extra.item), ...(session.queue || [])]
  .flatMap(entry => (entry[key] || []).map(item => item.id));
const imageIdsOf = session => idsOf(session, 'images');
const imagesInUse = () => new Set(store.list().flatMap(imageIdsOf));
const filesInUse = () => new Set(store.list().flatMap(session => idsOf(session, 'files')));

/**
 * @param {{removeWorktree?:boolean}} [options] also remove the session's worktree folder (never its branch); it is
 *   kept when another session (a fork) still works in it, or when git refuses (uncommitted changes)
 * @returns {Promise<{worktreeRemoved:boolean, worktreeError?:string}>}
 */
async function deleteSession(id, { removeWorktree: remove = false } = {}) {
  const session = requireSession(id);
  runtime.kill(id);
  stopRun(id); stopCheck(id); // a command of the Terminal pane, a `!` command or an automatic check dies with its session
  stopSessionDevServers(id); // and the preview pane's dev servers (process tree)
  store.remove(id);
  tasks.forget(id); removePromptFile(id); modelGate.forget(id); forgetRevision(id); // its model slot or its place in line (model-gate/)
  images.removeImages(imageIdsOf(session), imagesInUse()); // a fork may still show the same images
  uploads.removeFiles(idsOf(session, 'files'), filesInUse());
  broadcast({ type: 'removed', sessionId: id });
  if (!remove || !session.worktree) return { worktreeRemoved: false };
  if (store.list().some(other => other.worktree?.path === session.worktree.path)) {
    return { worktreeRemoved: false, worktreeError: 'סשן אחר עדיין עובד ב-worktree הזה.' };
  }
  const result = await removeWorktree(session.worktree);
  return { worktreeRemoved: result.removed, ...(result.error && { worktreeError: result.error }) };
}

/**
 * Removes attachments no session refers to. Images of messages taken off the queue (removed, edited, stopped) wait
 * until they are sent again or swept. Called by server.js once every session's items were built from the CLI's files
 * (session-cli-sync.js start): before that, images only those items refer to would count as unused.
 */
function sweepAttachments() {
  images.sweep(imagesInUse());
  uploads.sweep(filesInUse());
}

module.exports = { deleteSession, sweepAttachments };
