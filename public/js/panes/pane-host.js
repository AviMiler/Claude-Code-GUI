/**
 * The pane area beside the chat (like Claude Code Desktop): ONE resizable area with a tab strip; each open pane is a tab
 * and one pane is shown at a time. Opening a pane from anywhere adds or activates its tab; closing the last tab hides the
 * area. Inactive panes stay in the DOM (hidden), so a terminal's output, an editor's unsaved text or a half-typed comment
 * survive a tab switch. Which panes are open, the active one, the width and whether the docked area is hidden (its tabs kept,
 * by the top bar button) are remembered per browser. Main session only. Without room beside the chat the same area becomes an overlay drawer (pane-drawer.js).
 */
import { h } from '../dom.js';
import { createTabBar } from './pane-tab-bar.js';
import { recall, remember } from './pane-storage.js';
import { createAreaVisibility } from './pane-visibility.js';
import { hasDot, clearDot } from './pane-attention.js';
import { createPaneResizer } from './pane-resize.js';
import { createPaneDrawer } from './pane-drawer.js';

const OPEN_KEY = 'claude-gui.panes-open';
const ACTIVE_KEY = 'claude-gui.panes-active';
const WIDTH_KEY = 'claude-gui.panes-width';
const FIRST = 'details'; // Desktop shows the session details rail by default; its tab always comes first
const MIN_CHAT = 560;
const MIN_PANE = 280;
const DEFAULT_WIDTH = 340;

/**
 * @typedef {object} PaneDefinition
 * @property {string} id
 * @property {string} title
 * @property {string} icon
 * @property {(body:HTMLElement, session:object)=>void} render  draws the pane for the session; called on every refresh
 *   while it is the active tab, so it must be cheap and keep its own state (open sections, cached fetches)
 */

/**
 * @param {{workspace:HTMLElement, area:HTMLElement, onChange:()=>void}} elements workspace: the row holding the chat and the
 *   area; onChange: a pane opened, closed or became active (the topbar shows which ones are open)
 * @returns {{register:(pane:PaneDefinition)=>void, toggle:(id:string)=>void, open:(id:string)=>void, isOpen:(id:string)=>boolean,
 *   isActive:(id:string)=>boolean, toggleArea:()=>void, isAreaShown:()=>boolean, closeFocused:()=>void, refresh:(session:object|null)=>void}}
 */
export function createPaneHost({ workspace, area, onChange }) {
  const definitions = new Map();
  const sections = new Map(); // id -> { section, body }
  const saved = recall(OPEN_KEY, [FIRST]);
  let open = Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : [FIRST];
  if (open.includes(FIRST)) open = [FIRST, ...open.filter(id => id !== FIRST)]; // a saved order from before may hold it later
  let active = String(recall(ACTIVE_KEY, '') || '');
  let width = Number(recall(WIDTH_KEY, DEFAULT_WIDTH)) || DEFAULT_WIDTH;
  let lastSession = null;
  const views = h('div', { class: 'pane-views' });
  const bar = createTabBar({ definitions, openIds: () => open, getSession: () => lastSession,
    onSelect: id => activate(id), onClose: id => close(id), onOpen: id => show(id), onHide: () => visibility.hide() });
  const resizer = createPaneResizer({ workspace, area, minPane: MIN_PANE, minChat: MIN_CHAT,
    onResize: value => { width = value; }, onDone: value => remember(WIDTH_KEY, value) });
  area.append(resizer, h('div', { class: 'pane-frame' }, bar.node, views));
  const redraw = () => { refresh(); onChange(); };
  const drawer = createPaneDrawer({ workspace, area, onToggle: redraw });

  const hasRoom = () => workspace.clientWidth >= MIN_CHAT + Math.max(MIN_PANE, width);
  const visible = () => open.filter(id => definitions.has(id));
  const shownActive = () => (visible().includes(active) ? active : visible()[0] || '');
  const visibility = createAreaVisibility({ area, drawer, hasTabs: () => visible().length > 0, redraw });
  const areaOn = visibility.isOn;

  function sectionFor(id) {
    if (sections.has(id)) return sections.get(id);
    const body = h('div', { class: 'pane-body' });
    const section = h('section', { class: 'pane', id: `pane-${id}`, role: 'tabpanel', dataset: { pane: id },
      'aria-labelledby': `pane-tab-${id}`, hidden: true }, body);
    views.append(section); // attached once and never moved: moving would drop the focus of an input inside it
    sections.set(id, { section, body });
    return sections.get(id);
  }

  function refresh(session = lastSession) {
    lastSession = session;
    const ids = visible();
    drawer.setNarrow(!hasRoom());
    if (!session || !ids.length) drawer.close(); // the last tab closed inside the drawer, or the session went
    area.hidden = !session || !areaOn();
    if (area.hidden) return;
    area.style.width = drawer.narrow() ? drawer.width(Math.max(MIN_PANE, width)) : `${Math.max(MIN_PANE, width)}px`;
    const current = shownActive();
    clearDot(session.id, current); // showing a pane clears its dot; the others' tabs show theirs
    bar.update(ids.map(id => definitions.get(id)), current, new Set(ids.filter(id => hasDot(session.id, id))));
    for (const [id, { section }] of sections) section.hidden = id !== current;
    const { section, body } = sectionFor(current);
    section.hidden = false;
    definitions.get(current).render(body, session); // inactive panes keep their last drawing until shown again
    drawer.shown();
  }

  function changed() { remember(OPEN_KEY, open); remember(ACTIVE_KEY, active); redraw(); }

  /** Adds the pane's tab (the details tab first, the rest in opening order) and shows it. */
  function activate(id) {
    visibility.unhide(); // opening a pane shows a hidden area
    if (!open.includes(id)) open = id === FIRST ? [id, ...open] : [...open, id];
    active = id;
    changed();
  }

  /** Closes a tab; the tab beside it becomes active. Focus inside the area moves to the new active tab. */
  function close(id) {
    const ids = visible();
    const index = ids.indexOf(id);
    const hadFocus = area.contains(document.activeElement);
    open = open.filter(item => item !== id);
    if (active === id || !visible().includes(active)) {
      const rest = ids.filter(item => item !== id);
      active = rest[Math.min(Math.max(index, 0), rest.length - 1)] || '';
    }
    changed();
    if (hadFocus) (bar.strip.querySelector('.pane-tab.active .pane-tab-main') || document.querySelector('.topbar .pane-area-toggle'))?.focus(); // last tab: the area went
  }

  const isShown = id => open.includes(id) && shownActive() === id && areaOn();

  /** Opens or shows a pane; without room it opens the drawer on that pane. */
  function show(id) { if (drawer.narrow() && !drawer.isOpen()) drawer.open(); activate(id); }

  /** The top bar's one button: hides the shown area, else shows it (with no tab open: the details tab). Never closes a tab. */
  const toggleArea = () => (areaOn() ? visibility.hide() : show(shownActive() || FIRST));

  /** A shortcut toggle: opens a closed pane, shows an open or hidden one, closes the shown one (the drawer: closes it, tab kept). */
  function toggle(id) {
    if (!isShown(id)) return show(id);
    return drawer.narrow() ? drawer.close() : close(id);
  }

  // Crossing the room threshold docks or undocks the area; the top bar's pressed buttons follow.
  new ResizeObserver(() => { const before = drawer.narrow(); refresh(); if (drawer.narrow() !== before) onChange(); }).observe(workspace);

  return {
    register(pane) { definitions.set(pane.id, pane); },
    toggle,
    /** Opens or shows a pane (a button that "opens the diff" must never close it). */
    open: show,
    isOpen: id => open.includes(id), // the user's choice (the area may still be hidden: a closed drawer)
    isActive: isShown, // on screen now (false while the area is hidden)
    toggleArea,
    isAreaShown: areaOn,
    /** Closes the active tab (Desktop: Ctrl+\), or the drawer when the area is one; nothing while the area is hidden. */
    closeFocused() {
      if (area.hidden || !shownActive()) return;
      if (drawer.narrow()) drawer.close(); else close(shownActive());
    },
    refresh,
  };
}
