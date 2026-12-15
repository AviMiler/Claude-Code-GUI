/** Reads the open page for the panel: title, address, selected text and, only when asked, the visible text (runs inside the page through chrome.scripting). */

export const MAX_TEXT = 20000;

/**
 * Runs in the page (it must not use anything outside itself). The visible text costs a layout of the whole page, so it is
 * read only when `withText` is set (when a message is sent), never by the 2-second watch.
 * @param {number} max the most characters of selection and of page text
 * @param {boolean} withText read the page's visible text too
 * @returns {{title:string, url:string, selection:string, text?:string, textLength?:number}}
 */
export function readPage(max, withText) {
  const field = document.activeElement;
  const inField = field && /^(TEXTAREA|INPUT)$/.test(field.tagName) && typeof field.selectionStart === 'number' && field.selectionEnd > field.selectionStart;
  const selected = inField ? field.value.slice(field.selectionStart, field.selectionEnd) : String(getSelection() || '');
  const page = { title: document.title, url: location.href, selection: selected.trim().slice(0, max) };
  if (!withText) return page;
  const text = document.body ? document.body.innerText : '';
  return { ...page, text: text.slice(0, max), textLength: text.length };
}

/** @param {string} url @returns {boolean} the browser may let an extension script this address (chrome://, edge://, the store and the like never) */
export const scriptable = url => /^(https?|file):/i.test(url || '');

/**
 * @param {chrome.tabs.Tab} tab the active tab
 * @param {{withText?:boolean}} [options] withText: also read the visible text (for the message being sent)
 * @returns {Promise<{title:string, url:string, selection:string, text?:string, textLength?:number, restricted?:boolean}>} a page the
 *   browser does not let us read (chrome://, the store, a file without "allow access to file URLs") keeps only title and address
 */
export async function readTab(tab, { withText = false } = {}) {
  const fallback = { title: tab.title || '', url: tab.url || '', selection: '', restricted: true };
  if (!tab.id || !scriptable(tab.url)) return fallback;
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage, args: [MAX_TEXT, withText] });
    return result?.result ? { ...result.result } : fallback;
  } catch { return fallback; }
}
