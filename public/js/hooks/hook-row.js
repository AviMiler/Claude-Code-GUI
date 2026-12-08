/**
 * A hook run the CLI reported (item kind 'hook', lib/hook-events.js): one muted line (hook name, result, duration);
 * with output it opens to show it. Shown only when the CLI is started with --include-hook-events.
 */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { hookState, formatDuration } from './hook-state.js';

/** @param {{name:string, outcome:string, exitCode:number|null, output:string, durationMs?:number}} item @returns {HTMLElement} */
export function renderHookRow(item) {
  const { label, state } = hookState(item);
  const head = [icon('webhook', 'hook-icon'), h('span', { class: 'hook-name', dir: 'ltr' }, item.name),
    h('span', { class: 'hook-state' }, label)];
  if (item.durationMs !== undefined) head.push(h('span', { class: 'hook-time' }, formatDuration(item.durationMs)));
  if (!item.output) return h('div', { class: 'hook-row', dataset: { state }, title: 'Hook' }, ...head);
  return h('details', { class: 'hook-row', dataset: { state } }, h('summary', null, ...head), h('pre', { class: 'hook-output', dir: 'auto' }, item.output));
}
