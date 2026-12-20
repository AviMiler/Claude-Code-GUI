/** Order and filter of the background tasks list, shared by the /tasks panel and the Background tasks pane (pure, no DOM). */

/** The kinds the filter offers: id -> [Hebrew label, task types it covers; other = every remaining type]. */
export const KINDS = {
  all: ['הכול', undefined],
  agent: ['סוכנים', ['local_agent', 'remote_agent']],
  command: ['פקודות', ['local_bash']],
  other: ['אחר', null],
};

/** @param {{type?:string}} task @returns {'agent'|'command'|'other'} */
export function kindOf(task) {
  if (KINDS.agent[1].includes(task.type)) return 'agent';
  if (KINDS.command[1].includes(task.type)) return 'command';
  return 'other';
}

/** A task that is still working (status running); everything else is finished. */
export const isActive = task => task.status === 'running';

/** Active tasks first, then finished ones; inside each group the newest first (stable). @returns {object[]} a new array */
export function orderTasks(tasks) {
  return [...tasks].sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || (b.startedAt || 0) - (a.startedAt || 0));
}

/**
 * Both filters together (AND): the kind and, when asked, only the tasks that run now.
 * @param {object[]} tasks @param {string} kind a key of KINDS @param {boolean} [runningOnly] @returns {object[]}
 */
export function filterTasks(tasks, kind, runningOnly = false) {
  const pool = runningOnly ? tasks.filter(isActive) : tasks;
  return kind === 'all' || !KINDS[kind] ? pool : pool.filter(task => kindOf(task) === kind);
}

/** @param {object[]} tasks @param {boolean} [runningOnly] count only the running ones @returns {Record<string, number>} how many tasks each kind has (all included) */
export function kindCounts(tasks, runningOnly = false) {
  const pool = runningOnly ? tasks.filter(isActive) : tasks;
  const counts = { all: pool.length, agent: 0, command: 0, other: 0 };
  pool.forEach(task => { counts[kindOf(task)] += 1; });
  return counts;
}

/** @param {object[]} running @param {boolean} showAll @param {number} [cap] @returns {{shown:object[], hidden:number}} the rail card's short list: the first `cap`, or all */
export function capRunning(running, showAll, cap = 5) {
  return showAll ? { shown: running, hidden: 0 } : { shown: running.slice(0, cap), hidden: Math.max(0, running.length - cap) };
}
