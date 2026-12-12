/**
 * The tab strip at the top of the pane area: one tab per open pane (icon, title, always-visible close "x", a dot when the
 * pane has something new), the active one marked. Tabs are updated in place (never rebuilt) so a focused tab keeps its
 * focus across the frequent refreshes. Tabs never shrink: when they do not fit on one row they wrap
 * to the next (panes.css), so every open pane stays in sight.
 * Keyboard: arrows (mirrored in RTL), Home / End move between tabs; Enter / Space activate; Delete closes.
 */
import { h } from '../dom.js';
import { icon } from '../icons.js';

/**
 * @param {{strip:HTMLElement, onSelect:(id:string)=>void, onClose:(id:string)=>void}} options
 * @returns {{update:(panes:{id:string,title:string,icon:string}[], activeId:string, dotIds?:Set<string>)=>void}} dotIds: tabs showing the dot
 */
export function createPaneTabs({ strip, onSelect, onClose }) {
  const tabs = new Map(); // id -> { wrap, tab, close }
  strip.setAttribute('role', 'tablist');
  strip.setAttribute('aria-label', 'חלוניות פתוחות');

  function tabFor(pane) {
    if (tabs.has(pane.id)) return tabs.get(pane.id);
    const tab = h('button', { type: 'button', class: 'pane-tab-main', role: 'tab', id: `pane-tab-${pane.id}`,
      'aria-controls': `pane-${pane.id}`, title: pane.title, onClick: () => onSelect(pane.id) },
    icon(pane.icon), h('span', { class: 'pane-tab-title' }, pane.title), h('span', { class: 'pane-tab-dot', hidden: true, 'aria-hidden': 'true' }));
    const close = h('button', { type: 'button', class: 'pane-tab-close', title: `סגירת ${pane.title} (Ctrl+\\)`,
      'aria-label': `סגירת ${pane.title}`, onClick: () => onClose(pane.id) }, icon('x'));
    const wrap = h('div', { class: 'pane-tab', dataset: { pane: pane.id } }, tab, close);
    wrap.addEventListener('auxclick', event => { if (event.button === 1) onClose(pane.id); }); // middle click, like a browser
    tabs.set(pane.id, { wrap, tab, close });
    return tabs.get(pane.id);
  }

  strip.addEventListener('keydown', event => {
    const ids = [...strip.children].map(node => node.dataset.pane);
    const current = ids.indexOf(event.target.closest('.pane-tab')?.dataset.pane);
    if (current < 0) return;
    const rtl = getComputedStyle(strip).direction === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    let next = null;
    if (step) next = (current + step + ids.length) % ids.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ids.length - 1;
    else if (event.key === 'Delete') { event.preventDefault(); onClose(ids[current]); return; }
    if (next === null) return;
    event.preventDefault();
    onSelect(ids[next]);
    tabs.get(ids[next])?.tab.focus();
  });

  function update(panes, activeId, dotIds = new Set()) {
    const wanted = panes.map(pane => tabFor(pane).wrap);
    // Re-attach only when the order changed: moving a focused tab would drop its focus.
    if (wanted.some((node, index) => strip.children[index] !== node) || strip.children.length !== wanted.length) strip.replaceChildren(...wanted);
    for (const pane of panes) {
      const { wrap, tab, close } = tabs.get(pane.id);
      const active = pane.id === activeId;
      const dot = dotIds.has(pane.id);
      tab.querySelector('.pane-tab-dot').hidden = !dot;
      tab.title = dot ? `${pane.title} · חדש` : pane.title;
      wrap.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      close.tabIndex = active ? 0 : -1;
    }
  }

  return { update };
}
