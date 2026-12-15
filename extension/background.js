/** The toolbar button opens the side panel; the page's right-click menu sends the selection to Claude. */
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  chrome.contextMenus.create({ id: 'ask-selection', title: 'שאל את Claude על הבחירה', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'ask-page', title: 'שאל את Claude על העמוד', contexts: ['page'] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  chrome.sidePanel.open({ tabId: tab.id }); // must run straight from the click
  const text = info.menuItemId === 'ask-selection' ? 'הסבר לי את הטקסט שסימנתי' : 'סכם לי את העמוד';
  chrome.storage.session.set({ ask: text });
});
