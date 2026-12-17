/** Page-wide status: the brand crab (busy / waiting), the perched Clawd on the composer (clawd/perch.js) and the tab title with the count of sessions that need the user. */
import { state, activeSession } from './state.js';
import { markSeen } from './sidebar/unread.js';
import { notifyPreferences } from './notify.js';
import { setCrabState } from './crab.js';
import { syncPerch } from './clawd/perch.js';

/**
 * Updates the brand crab and the tab title from all sessions.
 * @param {HTMLElement} brand the sidebar's brand element (classes `waiting`, `busy` drive animations.css; its `.crab` follows)
 */
export function renderPageStatus(brand) {
  const sessions = [...state.sessions.values()].filter(item => !item.archived); // archived ones never need the user
  const waiting = sessions.filter(item => item.pendingPermissions?.length).length;
  const busy = !waiting && sessions.some(item => item.status === 'running');
  brand.classList.toggle('waiting', waiting > 0);
  brand.classList.toggle('busy', busy);
  setCrabState(brand.querySelector('.crab'), waiting ? 'waiting' : busy ? 'writing' : 'idle');
  syncPerch(activeSession()); // Clawd on the composer follows the open session
  // Sessions that need the user: waiting for an answer, or finished with an answer not seen yet.
  const attention = sessions.filter(item => item.pendingPermissions?.length || state.unread.has(item.id)).length;
  const count = notifyPreferences().title ? attention : 0;
  const session = activeSession();
  document.title = `${count ? `(${count}) ` : ''}${session ? `${session.name} – ` : ''}Claude Code`;
}

/**
 * An answer that arrived while the tab was hidden counts as seen once the user comes back to the tab.
 * @param {() => void} refresh re-renders the views after the unread mark is cleared
 * @param {() => Array<string|null>} [visible] the sessions on screen (main and split pane; default: the active one)
 */
export function watchPageVisibility(refresh, visible = () => [state.activeId]) {
  const markActiveSeen = () => {
    if (document.hidden || !visible().map(id => markSeen(id)).some(Boolean)) return;
    refresh();
  };
  document.addEventListener('visibilitychange', markActiveSeen);
  window.addEventListener('focus', markActiveSeen);
}
