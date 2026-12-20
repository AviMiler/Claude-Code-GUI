/** The "what the agent did" block of a subagent task: its latest tool calls and latest text, shared by the /tasks panel and the pane. */
import { h } from '../dom.js';
import { toolMeta } from '../render-tools.js';
import { collectActivity } from './subagent-activity.js';

const STATE_MARK = { running: '…', done: '✓', error: '✗' };
const workOpen = new Set(); // task ids whose activity is expanded (kept across redraws, every progress event redraws)

/**
 * @param {object} task a local_agent task @param {object[]} items the session's items @returns {HTMLElement|null} null when nothing is known yet
 */
export function subagentWork(task, items) {
  const activity = collectActivity(items, task.toolUseId);
  if (!activity) return null;
  const lines = activity.recent.map(tool => {
    const meta = toolMeta(tool.name, tool.input);
    const target = String(meta.target(tool.input) ?? '').replace(/\s+/g, ' ').slice(0, 120);
    return h('li', { class: `work-${tool.state}` }, h('span', { class: 'work-mark' }, STATE_MARK[tool.state]), ` ${meta.verb} `, h('code', { dir: 'ltr' }, target));
  });
  const hidden = activity.total - activity.recent.length;
  const failed = activity.failed ? ` · ${activity.failed} נכשלו` : '';
  const details = h('details', { class: 'subagent-work' }, h('summary', null, `מה הסוכן עשה (${activity.total} קריאות כלים${failed})`),
    hidden > 0 ? h('div', { class: 'work-more' }, `${hidden} קריאות מוקדמות יותר לא מוצגות`) : null,
    lines.length ? h('ul', null, ...lines) : null,
    activity.lastText ? h('div', { class: 'work-text', dir: 'auto', title: 'הטקסט האחרון של הסוכן' }, activity.lastText) : null);
  details.open = workOpen.has(task.id);
  details.addEventListener('toggle', () => { if (details.open) workOpen.add(task.id); else workOpen.delete(task.id); });
  return details;
}
