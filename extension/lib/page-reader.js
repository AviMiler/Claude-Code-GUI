/** Reads the open page for the panel: title, address, selected text and the visible text (runs inside the page through chrome.scripting). */

const MAX_TEXT = 20000;

/** Runs in the page (it must not use anything outside itself). */
function readPage(max) {
  const body = document.body;
  return { title: document.title, url: location.href, selection: String(getSelection() || '').trim(), text: body ? body.innerText.slice(0, max) : '' };
}

/**
 * @param {chrome.tabs.Tab} tab the active tab
 * @returns {Promise<{title:string, url:string, selection:string, text:string, restricted?:boolean}>} a page the browser does not let us read (chrome://, the store) keeps only title and address
 */
export async function readTab(tab) {
  const fallback = { title: tab.title || '', url: tab.url || '', selection: '', text: '', restricted: true };
  if (!tab.id || !/^https?:|^file:/.test(tab.url || '')) return fallback;
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage, args: [MAX_TEXT] });
    return result?.result ? { ...result.result } : fallback;
  } catch { return fallback; }
}
