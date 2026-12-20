/** Draws the transcript modal's body and title; on a re-read it appends only the new tail (open rows and scroll stay) and follows the end only when the user was there. */
import { h } from '../dom.js';
import { appendItem } from '../render-items.js';
import { settleTools } from '../render-tools.js';
import { transcriptCounts } from './subagent-transcript.js';
import { itemSignatures, planUpdate, isAtBottom } from './transcript-live-logic.js';

/**
 * @param {HTMLElement} body the scrolling list @param {HTMLElement} title @param {HTMLElement} badge the "חי" mark
 * @returns {(task:object, picked:object[], running:boolean)=>void} draw: the first call draws all, later calls only what changed
 */
export function createDraw(body, title, badge) {
  let drawn = null; // signatures of the items on screen; null before the first draw
  return function draw(task, picked, running) {
    const counts = transcriptCounts(picked);
    const failed = counts.failed ? ` · ${counts.failed} נכשלו` : '';
    title.textContent = `תמלול: ${task.description || task.agent || task.id} (${counts.tools} קריאות כלים${failed})`;
    badge.hidden = !running;
    const next = itemSignatures(picked);
    const plan = drawn ? planUpdate(drawn, next) : { mode: 'redraw', from: 0 };
    const follow = drawn !== null && isAtBottom(body);
    if (plan.mode === 'redraw') {
      body.replaceChildren();
      if (!picked.length) body.append(h('div', { class: 'notice' }, 'אין עדיין תמלול לסוכן הזה.'));
      picked.forEach(item => appendItem(body, item)); // results find their tool row, nested agents go inside their tool row
    } else if (plan.mode === 'append') {
      picked.slice(plan.from).forEach(item => appendItem(body, item));
    }
    if (!running) settleTools(body); // a running agent's open calls stay "running"
    drawn = next;
    if (follow && plan.mode !== 'none') body.scrollTop = body.scrollHeight;
  };
}
