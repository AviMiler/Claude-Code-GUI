/** The filters of the background tasks list: the kind (all / agents / commands / other) and "running now", both remembered in localStorage across redraws and reloads. */
import { h } from '../dom.js';
import { KINDS } from './task-list.js';

const KEY = 'claude-gui.tasks-filter';
const RUNNING_KEY = 'claude-gui.tasks-running-only';

const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ } };

/** @returns {string} the saved kind, 'all' when none or unknown */
export function savedKind() {
  try { const kind = localStorage.getItem(KEY); return KINDS[kind] ? kind : 'all'; } catch { return 'all'; } // storage may be blocked
}

/** @returns {boolean} whether "running now" was left on */
export function savedRunningOnly() {
  try { return localStorage.getItem(RUNNING_KEY) === '1'; } catch { return false; }
}

/**
 * @param {{kind:string, counts:Record<string, number>, runningOnly:boolean, runningCount:number, extra?:(HTMLElement|null)[],
 *   onChange:(next:{kind:string, runningOnly:boolean})=>void}} options counts from kindCounts (already limited by runningOnly); extra: more controls on the row
 * @returns {HTMLElement} the kind switch, the "running now" toggle and the extras; every choice is saved before onChange
 */
export function taskFilter({ kind, counts, runningOnly, runningCount, extra = [], onChange }) {
  const option = id => h('button', { type: 'button', class: kind === id ? 'on' : '', 'aria-pressed': String(kind === id),
    onClick: () => { save(KEY, id); onChange({ kind: id, runningOnly }); } }, `${KINDS[id][0]} (${counts[id] || 0})`);
  const running = h('button', { type: 'button', class: `task-running-toggle${runningOnly ? ' on' : ''}`, 'aria-pressed': String(runningOnly),
    title: 'הצגת המשימות שרצות עכשיו בלבד (משולב עם סינון הסוג)',
    onClick: () => { save(RUNNING_KEY, runningOnly ? '0' : '1'); onChange({ kind, runningOnly: !runningOnly }); } }, `רצות עכשיו (${runningCount})`);
  return h('div', { class: 'task-filter-bar' },
    h('div', { class: 'grouping-switch task-filter', role: 'group', 'aria-label': 'סינון משימות לפי סוג' }, Object.keys(KINDS).map(option)),
    h('div', { class: 'task-filter-extra' }, running, ...extra.filter(Boolean)));
}
