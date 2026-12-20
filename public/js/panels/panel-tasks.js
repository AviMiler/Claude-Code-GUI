/** /tasks: background tasks of the session (shell commands, subagents, Monitor) — running first, kind filter, live status, output tail, stop. */
import { h, timeAgo, formatTokens } from '../dom.js';
import { section, row, list, empty, badge, button } from './kit.js';
import { TASKS_EVENT } from '../events.js';
import { taskBadges, duration } from '../tasks/task-format.js';
import { readTaskOutput, stopTask } from '../tasks/task-actions.js';
import { isSubagent, subagentDetail } from '../tasks/subagent-detail.js';
import { isActive, orderTasks, filterTasks, kindCounts } from '../tasks/task-list.js';
import { savedKind, savedRunningOnly, taskFilter } from '../tasks/task-filter.js';
import { isCollapsed, collapseToggle, collapseAllButton } from '../tasks/task-collapse.js';

/**
 * @param {HTMLElement} body
 * @param {{session:object|null, liveSession:()=>object|null, scope:object, api:object, toast:(message:string, type?:string)=>void}} context
 */
export function renderTasksPanel(body, context) {
  if (!context.session) return body.append(empty('משימות רקע שייכות לסשן. פתח סשן כדי לראות אותן.'));
  const sessionId = context.session.id;
  const open = new Set(); // task ids whose output is shown
  const outputs = new Map(); // task id -> output node (kept across redraws)
  const holder = h('div');
  let kind = savedKind(); // the task-kind filter (task-filter.js)
  let runningOnly = savedRunningOnly(); // the "running now" filter, combined with the kind

  const control = (subtype, payload) => context.api.control(context.scope, subtype, payload);

  async function loadOutput(task) {
    const node = outputs.get(task.id) || h('pre', { class: 'output-pre', dir: 'ltr' });
    outputs.set(task.id, node);
    node.textContent = 'טוען…';
    node.textContent = await readTaskOutput(control, task);
  }

  function taskRow(task) {
    const badges = taskBadges(task).map(({ text, tone }) => badge(text, tone));
    const facts = [`התחיל ${timeAgo(task.startedAt)}`, duration(task),
      !isSubagent(task) && task.usage?.tokens ? `${formatTokens(task.usage.tokens)} טוקנים` : null, // a subagent's tokens are shown by its context line
      task.usage?.toolUses ? `${task.usage.toolUses} קריאות כלים` : null,
      task.lastTool && task.status === 'running' ? `כלי אחרון: ${task.lastTool}` : null].filter(Boolean).join(' · ');
    const toggle = collapseToggle(`${sessionId}|${task.id}`, draw);
    const name = task.description || task.agent || task.id;
    if (isCollapsed(`${sessionId}|${task.id}`)) return h('div', { class: 'list-row task-compact' }, toggle, h('span', { class: 'task-title', dir: 'auto' }, name), h('span', { class: 'task-badges' }, ...badges)); // one compact row: chevron (start), title, the same badges as the open row (end)
    const toggleOutput = () => {
      if (open.delete(task.id)) return draw();
      open.add(task.id);
      draw();
      return loadOutput(task);
    };
    return row({
      title: h('span', { class: 'task-name' }, toggle, h('span', { dir: 'auto' }, name)),
      badges,
      sub: h('span', null, facts, task.summary ? h('div', { dir: 'auto' }, task.summary) : null,
        isSubagent(task) ? subagentDetail(task, context.liveSession()?.items, sessionId) : null),
      actions: [
        button(open.has(task.id) ? 'הסתרת פלט' : 'פלט', toggleOutput, { iconName: 'terminal' }),
        open.has(task.id) ? button('רענון', () => loadOutput(task), { iconName: 'refresh', title: 'קריאה מחדש של סוף הפלט' }) : null,
        task.status === 'running' ? button('עצירה', () => stopTask(control, task, context.toast), { variant: 'danger', iconName: 'stop' }) : null,
      ].filter(Boolean),
      details: open.has(task.id) ? outputs.get(task.id) : null,
    });
  }

  function draw() {
    const tasks = context.liveSession()?.id === sessionId ? context.liveSession().tasks || [] : [];
    const running = tasks.filter(isActive).length;
    const shown = orderTasks(filterTasks(tasks, kind, runningOnly));
    holder.replaceChildren(
      h('p', { class: 'lead' }, running ? `${running} רצות עכשיו · ` : '', `${tasks.length} בסך הכול בסשן הזה (עד ש-Claude Code נסגר). הרצות מוצגות ראשונות.`),
      tasks.length ? taskFilter({ kind, counts: kindCounts(tasks, runningOnly), runningOnly, runningCount: running,
        extra: [collapseAllButton(shown.map(task => `${sessionId}|${task.id}`), draw)], onChange: next => { ({ kind, runningOnly } = next); draw(); } }) : null,
      shown.length ? list(shown.map(taskRow))
        : empty(tasks.length ? (runningOnly ? 'אין משימות שרצות עכשיו מהסוג שנבחר.' : 'אין משימות מהסוג שנבחר.') : 'אין משימות רקע. כש-Claude מריץ פקודה ארוכה ברקע או סוכן משנה, היא תופיע כאן.'));
  }

  // Redraw on task events while this panel is on screen; stop listening once it is gone.
  const onTasks = event => {
    if (!holder.isConnected) return window.removeEventListener(TASKS_EVENT, onTasks);
    if (event.detail.sessionId === sessionId) draw();
    return undefined;
  };
  window.addEventListener(TASKS_EVENT, onTasks);
  draw();
  body.append(section('משימות רקע', 'פקודות וסוכנים ש-Claude הריץ ברקע. כל עוד משימה רצה, Claude Code לא נסגר מחוסר פעילות. '
    + '"פלט" מציג את סוף מה שהפקודה כתבה (עד 8KB).', holder));
  return undefined;
}
