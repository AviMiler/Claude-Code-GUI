/** "הצגת תמלול" of a subagent: its full conversation (prompt, messages, thinking, every tool call with input and result) in a modal, drawn by the chat's own item renderer. */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { api } from '../api.js';
import { appendItem } from '../render-items.js';
import { settleTools } from '../render-tools.js';
import { liveTranscript, transcriptCounts } from './subagent-transcript.js';

/** @returns {HTMLElement|null} the button, null for a task with no tool call to look the agent up by @param {object} task @param {object[]} items the session's items @param {string} sessionId */
export function transcriptButton(task, items, sessionId) {
  if (!task.toolUseId || !sessionId) return null;
  return h('button', { type: 'button', class: 'btn small transcript-open', onClick: () => openTranscript(task, items, sessionId) }, icon('list'), 'הצגת תמלול');
}

function fill(body, title, task, picked) {
  const counts = transcriptCounts(picked);
  const failed = counts.failed ? ` · ${counts.failed} נכשלו` : '';
  title.textContent = `תמלול: ${task.description || task.agent || task.id} (${counts.tools} קריאות כלים${failed})`;
  body.replaceChildren();
  if (!picked.length) body.append(h('div', { class: 'notice' }, 'אין עדיין תמלול לסוכן הזה.'));
  picked.forEach(item => appendItem(body, item)); // results find their tool row, nested agents go inside their tool row
  if (task.status !== 'running') settleTools(body); // a running agent's open calls stay "running"
}

/** The CLI's file when it has one (the whole conversation), else what the browser holds. */
async function load(task, items, sessionId) {
  try {
    const { items: fromFile } = await api.subagentTranscript(sessionId, task.toolUseId);
    if (fromFile.length) return fromFile;
  } catch (error) {
    console.error('[transcript] file not read:', error.message);
  }
  return liveTranscript(items, task);
}

/** Opens the modal. The dialog lives on document.body, so the redraws of the task list never touch it; it shows what was read once (no refresh). */
export function openTranscript(task, items, sessionId) {
  const title = h('span', { class: 'transcript-title', dir: 'auto' }, 'תמלול: טוען…');
  const body = h('div', { class: 'transcript-body' });
  const dialog = h('dialog', { class: 'file-viewer subagent-transcript', 'aria-label': 'תמלול סוכן משנה' });
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.append(h('div', { class: 'file-viewer-head' }, icon('list'), title,
    h('button', { type: 'button', class: 'icon-button', title: 'סגירה (Esc)', onClick: close }, icon('x'))), body);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('mousedown', event => { if (event.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
  load(task, items, sessionId).then(picked => { if (dialog.isConnected) fill(body, title, task, picked); });
}
