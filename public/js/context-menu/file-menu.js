/**
 * The menu of a file path (an element with data-file-path: the open-file buttons of tool rows and changed-files cards,
 * the file headers of the Changes pane, the file rows of the Files pane's tree): open in the viewer, edit, preview (html,
 * image, pdf), terminal, show in the explorer, open in the editor, copy the file name, the full or the relative path, add
 * it as an @ reference; on a Changes pane header also discard the file's changes.
 */
import { api } from '../api.js';
import { copyText } from '../dom.js';
import { toast } from '../ui.js';
import { state } from '../state.js';
import { openFileViewer } from '../file-viewer.js';
import { canOpenInFiles, openInFiles } from '../files/open-in-files.js';
import { canOpenInTerminal, openInTerminal } from '../terminal/open-in-terminal.js';
import { canPreview, openPreview } from '../preview/open-preview.js';
import { openContextMenu, hasSelection } from './menu.js';
import { relativePath, baseName } from './paths.js';
import { discardMenuEntry } from '../panes/file-discard.js';

/** The session a path belongs to: the split pane's (its element carries the id) or the main one. */
const sessionOf = element => state.sessions.get(element.closest('[data-split-session]')?.dataset.splitSession || state.activeId) || null;

/** @-reference as the CLI reads it: quoted when the path has spaces. */
const reference = path => (/\s/.test(path) ? `@"${path}" ` : `@${path} `);

const outside = promise => promise.catch(error => toast(error.message, 'error')); // the server's Hebrew reason
const copy = async (text, done = 'הנתיב הועתק') => { await copyText(text); toast(done); };

/** The copy items of a file's or a folder's menu. @param {{cwd:string}} session @param {string} path absolute */
export function copyPathEntries(session, path) {
  const relative = relativePath(session.cwd, path);
  return [
    { icon: 'copy', title: 'העתקת הנתיב המלא', onSelect: () => copy(path) },
    { icon: 'copy', title: 'העתקת הנתיב היחסי', disabled: !relative, desc: relative ? null : 'מחוץ לתיקיית הסשן', onSelect: () => copy(relative) },
  ];
}

/**
 * The items of a file's menu (the Files pane's tree rows build it too).
 * @param {{session:{id:string, cwd:string}, path:string, inMain:boolean, insert:((text:string)=>void)|null, element?:HTMLElement|null}} options
 *   path: absolute; inMain: not a split pane (the editor, preview, terminal and @ items belong to the main one);
 *   element: the data-file-path element, for a Changes pane header's discard item
 */
export function fileMenuEntries({ session, path, inMain, insert, element = null }) {
  const relative = relativePath(session.cwd, path);
  return [
    { icon: 'eye', title: 'פתיחה בצופה', onSelect: () => openFileViewer(session.id, path, null) },
    canOpenInFiles(session.id) && inMain && { icon: 'pencil', title: 'עריכה בחלונית הקבצים', onSelect: () => openInFiles(session.id, path) },
    inMain && canPreview(session.id, path) && { icon: 'globe', title: 'תצוגה מקדימה', onSelect: () => openPreview(session.id, path) },
    inMain && canOpenInTerminal(session.id) && { icon: 'terminal', title: 'פתיחה בטרמינל', onSelect: () => openInTerminal(session.id, path) },
    { icon: 'folder', title: 'הצג בסייר הקבצים', onSelect: () => outside(api.revealFile(session.id, path)) },
    { icon: 'external', title: 'פתח בעורך', onSelect: () => outside(api.openInEditor(session.id, path)) },
    { icon: 'copy', title: 'העתקת שם הקובץ', onSelect: () => copy(baseName(path), 'השם הועתק') },
    ...copyPathEntries(session, path),
    inMain && { icon: 'at', title: 'הוספה לתיבת הכתיבה (@)', onSelect: () => insert(reference(relative || path)) },
    element && discardMenuEntry(element), // a Changes pane file header only
  ].filter(Boolean);
}

/**
 * One listener for the whole page. @param {{insert:(text:string)=>void}} composer the main composer (the split pane's
 * small composer has no @ references, so a path there offers no "add")
 */
export function enableFileMenus({ insert }) {
  document.addEventListener('contextmenu', event => {
    const element = event.target.closest('[data-file-path]');
    const session = element && sessionOf(element);
    if (!session || hasSelection()) return;
    event.preventDefault();
    const inMain = !element.closest('[data-split-session]');
    openContextMenu(event, fileMenuEntries({ session, path: element.dataset.filePath, inMain, insert, element }));
  });
}
