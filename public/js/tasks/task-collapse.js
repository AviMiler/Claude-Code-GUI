/** Collapsing a background task's card to one compact row: which tasks are collapsed (kept across redraws, every task event redraws) and the buttons. */
import { h } from '../dom.js';
import { icon } from '../icons.js';

const collapsed = new Set(); // keys of collapsed tasks: the pane uses "session|task", the panel the task id

export const isCollapsed = key => collapsed.has(key);

/** The chevron that collapses or expands one task. @param {string} key @param {()=>void} onChange redraws */
export function collapseToggle(key, onChange) {
  const closed = collapsed.has(key);
  return h('button', { type: 'button', class: `icon-button task-toggle${closed ? ' closed' : ''}`, 'aria-expanded': String(!closed),
    title: closed ? 'הרחבת המשימה' : 'כיווץ לשורה אחת',
    onClick: () => { if (!collapsed.delete(key)) collapsed.add(key); onChange(); } }, icon('chevron-down'));
}

/** "Collapse all" / "Expand all" for the tasks on screen. @param {string[]} keys the shown tasks @param {()=>void} onChange @returns {HTMLElement|null} null with fewer than two tasks */
export function collapseAllButton(keys, onChange) {
  if (keys.length < 2) return null;
  const all = keys.every(key => collapsed.has(key));
  return h('button', { type: 'button', class: 'task-collapse-all', title: 'כיווץ או הרחבה של כל המשימות המוצגות',
    onClick: () => { keys.forEach(key => (all ? collapsed.delete(key) : collapsed.add(key))); onChange(); } }, all ? 'הרחבת הכול' : 'כיווץ הכול');
}
