/** "הצגת תמלול" of a subagent: its full conversation (prompt, messages, thinking, every tool call with input and result) in a modal, drawn by the chat's own item renderer and kept live while the agent runs. */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { api } from '../api.js';
import { state } from '../state.js';
import { TASKS_EVENT } from '../events.js';
import { liveTranscript } from './subagent-transcript.js';
import { createDraw } from './transcript-draw.js';
import { followTranscript } from './transcript-live.js';

/** @returns {HTMLElement|null} the button, null for a task with no tool call to look the agent up by @param {object} task @param {object[]} items the session's items @param {string} sessionId */
export function transcriptButton(task, items, sessionId) {
  if (!task.toolUseId || !sessionId) return null;
  return h('button', { type: 'button', class: 'btn small transcript-open', onClick: () => openTranscript(task, items, sessionId) }, icon('list'), 'הצגת תמלול');
}

/** The CLI's file when it has one (the whole conversation), else what the browser holds, with a notice saying why it is partial. */
async function load(task, sessionId) {
  let reason = 'missing';
  try {
    const { items: fromFile } = await api.subagentTranscript(sessionId, task.toolUseId);
    if (fromFile.length) return fromFile;
  } catch (error) {
    console.error('[transcript] file not read:', error.message);
    reason = 'failed';
  }
  return liveTranscript(state.sessions.get(sessionId)?.items || [], task, reason);
}

/** Opens the modal. The dialog lives on document.body, so the redraws of the task list never touch it; while the task runs it re-reads (see transcript-live.js). */
export function openTranscript(task, items, sessionId) {
  const title = h('span', { class: 'transcript-title', dir: 'auto' }, 'תמלול: טוען…'); // "טוען…" only until the first read
  const badge = h('span', { class: 'badge success transcript-live', hidden: true, title: 'התמלול מתעדכן בזמן אמת' }, 'חי');
  const body = h('div', { class: 'transcript-body' });
  const dialog = h('dialog', { class: 'file-viewer subagent-transcript', 'aria-label': 'תמלול סוכן משנה' });
  const currentTask = () => state.sessions.get(sessionId)?.tasks?.find(entry => entry.id === task.id) || task;
  const follow = followTranscript({
    read: () => load(currentTask(), sessionId), getTask: currentTask, draw: createDraw(body, title, badge), isOpen: () => dialog.isConnected,
    listen: onEvent => {
      const handler = event => { if (event.detail?.sessionId === sessionId) onEvent(); };
      window.addEventListener(TASKS_EVENT, handler);
      return () => window.removeEventListener(TASKS_EVENT, handler);
    },
  });
  const close = () => { follow.stop(); dialog.close(); dialog.remove(); };
  dialog.append(h('div', { class: 'file-viewer-head' }, icon('list'), title, badge,
    h('button', { type: 'button', class: 'icon-button', title: 'סגירה (Esc)', onClick: close }, icon('x'))), body);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('mousedown', event => { if (event.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
  follow.start();
}
