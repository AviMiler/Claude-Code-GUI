/**
 * The right-click menu of a Files-pane folder row: a new terminal in it and the path copies. A file row has no handler
 * here: it carries data-file-path, so the page's file menu (context-menu/file-menu.js) opens on it.
 */
import { openContextMenu } from '../context-menu/menu.js';
import { copyPathEntries } from '../context-menu/file-menu.js';
import { joinPath } from '../context-menu/paths.js';
import { canOpenInTerminal, openInTerminal } from '../terminal/open-in-terminal.js';

/**
 * @param {{id:string, cwd:string}} session @param {string} path relative to the session's folder (the server resolves and validates it)
 * @returns {(event:MouseEvent)=>void} a contextmenu listener
 */
export function folderMenu(session, path) {
  return event => {
    event.preventDefault();
    openContextMenu(event, [
      canOpenInTerminal(session.id) && { icon: 'terminal', title: 'פתיחה בטרמינל', onSelect: () => openInTerminal(session.id, path) },
      ...copyPathEntries(session, joinPath(session.cwd, path)),
    ].filter(Boolean));
  };
}
