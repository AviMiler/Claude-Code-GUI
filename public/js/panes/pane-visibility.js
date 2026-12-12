/**
 * Whether the pane area is on screen: the docked area can be hidden by the top bar button (a saved flag, its tabs kept);
 * the drawer is on screen only while open. Hiding never closes a tab; opening any pane clears the flag.
 */
import { recall, remember } from './pane-storage.js';

const HIDDEN_KEY = 'claude-gui.panes-hidden';

/**
 * @param {{area:HTMLElement, drawer:{narrow:()=>boolean, isOpen:()=>boolean, close:()=>void}, hasTabs:()=>boolean, redraw:()=>void}} options
 *   redraw: the host redraws the area and tells the top bar
 * @returns {{isOn:()=>boolean, hide:()=>void, unhide:()=>void}}
 */
export function createAreaVisibility({ area, drawer, hasTabs, redraw }) {
  let hidden = recall(HIDDEN_KEY, false) === true;
  const set = value => { hidden = value; remember(HIDDEN_KEY, value); };
  return {
    /** The area is on screen now (a session aside): some tab is open and the docked area is not hidden / the drawer is open. */
    isOn: () => hasTabs() && (drawer.narrow() ? drawer.isOpen() : !hidden),
    /** Hides the whole area and keeps its tabs: the docked area by the saved flag, the drawer by closing. */
    hide() {
      if (drawer.narrow()) return drawer.close();
      const hadFocus = area.contains(document.activeElement);
      set(true);
      redraw();
      if (hadFocus) document.querySelector('.topbar .pane-area-toggle')?.focus({ preventScroll: true }); // the top bar was just rebuilt
      return undefined;
    },
    unhide() { if (hidden) set(false); },
  };
}
