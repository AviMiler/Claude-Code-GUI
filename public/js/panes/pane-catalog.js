/**
 * The known panes in the order the "+" menu lists them, with their shortcuts. Icon and title come from each pane's own
 * definition (pane-host.js); this table only says which ids exist, their order and their shortcut text.
 */

/** @type {{id:string, key:string}[]} key: the shortcut shown as the menu hint ('' when there is none) */
export const PANES = [
  { id: 'changes', key: 'Ctrl+Shift+D' },
  { id: 'files', key: '' },
  { id: 'terminal', key: 'Ctrl+`' },
  { id: 'preview', key: '' },
  { id: 'side', key: 'Ctrl+;' },
  { id: 'plan', key: '' },
  { id: 'tasks', key: '' },
  { id: 'details', key: '' },
];
