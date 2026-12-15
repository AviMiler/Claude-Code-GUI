/** The toolbar button opens the side panel; the page's right-click menu opens it in that window and leaves the question for that window's panel (storage.session). */

const MENUS = [
  { id: 'ask-selection', title: 'שאל את Claude על הבחירה', contexts: ['selection'] },
  { id: 'ask-page', title: 'שאל את Claude על העמוד', contexts: ['page'] },
];
const ASKS = { 'ask-selection': 'הסבר לי את הטקסט שסימנתי', 'ask-page': 'סכם לי את העמוד' };
const MAX_SELECTION = 20000;

chrome.runtime.onInstalled.addListener(async () => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(error => console.warn('[claude-ext] side panel behaviour:', error));
  await chrome.contextMenus.removeAll(); // onInstalled also runs on a browser update, when the items still exist
  for (const item of MENUS) chrome.contextMenus.create(item);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const text = ASKS[info.menuItemId];
  if (!text || !tab || !(tab.windowId >= 0)) return; // a click inside the panel itself has no tab
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(error => console.warn('[claude-ext] open side panel:', error)); // must run straight from the click
  const selection = info.menuItemId === 'ask-selection' ? String(info.selectionText || '').slice(0, MAX_SELECTION) : '';
  chrome.storage.session.set({ ask: { text, selection, url: info.pageUrl || tab.url || '', windowId: tab.windowId, at: Date.now() } });
});
