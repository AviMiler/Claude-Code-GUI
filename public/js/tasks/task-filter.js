/** The kind filter of the background tasks list (all / agents / commands / other), remembered in localStorage across redraws and reloads. */
import { h } from '../dom.js';
import { KINDS } from './task-list.js';

const KEY = 'claude-gui.tasks-filter';

/** @returns {string} the saved kind, 'all' when none or unknown */
export function savedKind() {
  try { const kind = localStorage.getItem(KEY); return KINDS[kind] ? kind : 'all'; } catch { return 'all'; } // storage may be blocked
}

/**
 * @param {string} kind the selected kind @param {Record<string, number>} counts from kindCounts
 * @param {(kind:string)=>void} onPick called after the choice is saved
 * @returns {HTMLElement}
 */
export function taskFilter(kind, counts, onPick) {
  const option = id => h('button', { type: 'button', class: kind === id ? 'on' : '', 'aria-pressed': String(kind === id),
    onClick: () => { try { localStorage.setItem(KEY, id); } catch { /* storage may be blocked */ } onPick(id); } }, `${KINDS[id][0]} (${counts[id] || 0})`);
  return h('div', { class: 'grouping-switch task-filter', role: 'group', 'aria-label': 'סינון משימות לפי סוג' }, Object.keys(KINDS).map(option));
}
