/**
 * The top bar's ONE button for the whole pane area: pressed (aria-pressed, `.on`) while the area is on screen, with the
 * attention dot when any pane has one. A click shows or hides the area; it never closes a tab (the host decides).
 */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { PANES } from './pane-catalog.js';
import { noteContent, hasDot, clearDot } from './pane-attention.js';

/**
 * @param {{areaShown:()=>boolean, paneActive:(id:string)=>boolean, onToggleArea:()=>void}} handlers
 * @param {object} session the main session
 * @returns {HTMLElement}
 */
export function areaButton(handlers, session) {
  noteContent(session);
  for (const { id } of PANES) if (handlers.paneActive(id)) clearDot(session.id, id); // a shown pane's dot goes
  const shown = handlers.areaShown();
  const dot = PANES.some(({ id }) => hasDot(session.id, id));
  const title = `${shown ? 'הסתרת' : 'הצגת'} חלונית הצד${dot ? ' · חדש' : ''}`;
  return h('button', { type: 'button', class: `icon-button pane-area-toggle${shown ? ' on' : ''}`, 'aria-pressed': String(shown), title, 'aria-label': title,
    onClick: handlers.onToggleArea }, icon('panel-right', 'mirror'), dot ? h('span', { class: 'pane-dot', 'aria-hidden': 'true' }) : null);
}
