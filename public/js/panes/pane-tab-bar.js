/**
 * The top of the pane area: the tab strip (pane-tabs.js; it wraps onto more rows) with, at its end and always visible, a "+" button
 * (a menu of the panes that are not open) and a button that hides the whole area while keeping its tabs.
 */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { openContextMenu } from '../context-menu/menu.js';
import { createPaneTabs } from './pane-tabs.js';
import { PANES } from './pane-catalog.js';
import { hasContent, hasDot } from './pane-attention.js';

/**
 * @param {{definitions:Map<string,{id:string,title:string,icon:string}>, openIds:()=>string[], getSession:()=>object|null,
 *   onSelect:(id:string)=>void, onClose:(id:string)=>void, onOpen:(id:string)=>void, onHide:()=>void}} options
 * @returns {{node:HTMLElement, strip:HTMLElement, update:(panes:object[], activeId:string, dotIds:Set<string>)=>void}}
 */
export function createTabBar({ definitions, openIds, getSession, onSelect, onClose, onOpen, onHide }) {
  const strip = h('div', { class: 'pane-tabs' });
  const tabs = createPaneTabs({ strip, onSelect, onClose });

  /** Registered panes that are not open; Plan / Background tasks only while the session has something there. */
  function addable() {
    const session = getSession();
    return PANES.filter(({ id }) => definitions.has(id) && !openIds().includes(id) && (!session || hasContent(id, session)));
  }

  function menu(event) {
    const session = getSession();
    const list = addable();
    openContextMenu(event, list.length
      ? list.map(({ id, key }) => ({ icon: definitions.get(id).icon, title: definitions.get(id).title, hint: key,
        tag: session && hasDot(session.id, id) ? 'חדש' : '', onSelect: () => onOpen(id) }))
      : [{ icon: 'check', title: 'כל החלוניות פתוחות', disabled: true }]);
  }

  const add = h('button', { type: 'button', class: 'icon-button pane-bar-button', title: 'פתיחת חלונית', 'aria-label': 'פתיחת חלונית',
    'aria-haspopup': 'menu', onClick: menu }, icon('plus'));
  const hide = h('button', { type: 'button', class: 'icon-button pane-bar-button', title: 'הסתרת חלונית הצד', 'aria-label': 'הסתרת חלונית הצד',
    onClick: onHide }, icon('panel-right', 'mirror'));
  const node = h('div', { class: 'pane-tabbar' }, strip, h('div', { class: 'pane-tab-actions' }, add, hide));

  return { node, strip, update: (panes, activeId, dotIds) => tabs.update(panes, activeId, dotIds) };
}
