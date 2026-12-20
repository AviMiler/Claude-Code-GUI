/** "הצגת תמלול" of a subagent: its full conversation (messages, every tool call with input and result) in a modal, drawn by the chat's own item renderer. */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { appendItem } from '../render-items.js';
import { settleTools } from '../render-tools.js';
import { transcriptItems, transcriptCounts } from './subagent-transcript.js';

/** @returns {HTMLElement|null} the button, null while the subagent has no items @param {object} task @param {object[]} items the session's items */
export function transcriptButton(task, items) {
  if (!transcriptItems(items, task.toolUseId).length) return null;
  return h('button', { type: 'button', class: 'btn small transcript-open', onClick: () => openTranscript(task, items) }, icon('list'), 'הצגת תמלול');
}

function fill(body, title, task, items) {
  const picked = transcriptItems(items, task.toolUseId);
  const counts = transcriptCounts(picked);
  const failed = counts.failed ? ` · ${counts.failed} נכשלו` : '';
  title.textContent = `תמלול: ${task.description || task.agent || task.id} (${counts.tools} קריאות כלים${failed})`;
  body.replaceChildren();
  picked.forEach(item => appendItem(body, item)); // results find their tool row, nested agents go inside their tool row
  if (task.status !== 'running') settleTools(body); // a running agent's open calls stay "running"
}

/** Opens the modal. The dialog lives on document.body, so the redraws of the task list never touch it; it shows the items it was given once (no refresh). */
export function openTranscript(task, items) {
  const title = h('span', { class: 'transcript-title', dir: 'auto' });
  const body = h('div', { class: 'transcript-body' });
  const dialog = h('dialog', { class: 'file-viewer subagent-transcript', 'aria-label': 'תמלול סוכן משנה' });
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.append(h('div', { class: 'file-viewer-head' }, icon('list'), title,
    h('button', { type: 'button', class: 'icon-button', title: 'סגירה (Esc)', onClick: close }, icon('x'))), body);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('mousedown', event => { if (event.target === dialog) close(); });
  fill(body, title, task, items);
  document.body.append(dialog);
  dialog.showModal();
}
