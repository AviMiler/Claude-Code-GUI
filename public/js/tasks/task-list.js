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

/** @param {object[]} tasks @param {string} kind a key of KINDS @returns {object[]} */
export function filterTasks(tasks, kind) {
  return kind === 'all' || !KINDS[kind] ? tasks : tasks.filter(task => kindOf(task) === kind);
}

/** @returns {Record<string, number>} how many tasks each kind has (all included) */
export function kindCounts(tasks) {
  const counts = { all: tasks.length, agent: 0, command: 0, other: 0 };
  tasks.forEach(task => { counts[kindOf(task)] += 1; });
  return counts;
}
