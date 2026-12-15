/**
 * The GUI's line to the browser extension's side panel: the panel's exact origin (the frame's parent, from
 * location.ancestorOrigins), messages both ways with that origin only, and the fresh page reading asked for when a message is sent.
 */

/**
 * Pure.
 * @param {{ancestorOrigins?:ArrayLike<string>}} where the page's location
 * @param {boolean} framed the page is inside a frame
 * @returns {string} the origin of the extension page that frames the GUI, or '' (not framed, or framed by anything else)
 */
export function extensionOrigin(where, framed) {
  const parent = framed && where?.ancestorOrigins?.length ? String(where.ancestorOrigins[0]) : '';
  return /^chrome-extension:\/\/[a-p]{32}$/.test(parent) ? parent : '';
}

export const parentOrigin = typeof window === 'undefined' ? '' : extensionOrigin(window.location, window.parent !== window);
const waiting = new Map();

/** @param {{type:string}&object} message @returns {void} */
export function toParent(message) {
  if (parentOrigin) window.parent.postMessage({ source: 'claude-gui', ...message }, parentOrigin);
}

/** @param {(data:{type:string}&object)=>void} handler every message from the panel except the answers to requestPage */
export function onParent(handler) {
  window.addEventListener('message', event => {
    if (!parentOrigin || event.source !== window.parent || event.origin !== parentOrigin || event.data?.source !== 'claude-ext') return;
    if (event.data.type === 'page') return waiting.get(event.data.id)?.(event.data.page);
    handler(event.data);
  });
}

/**
 * Asks the panel to read the open page now (the page may have changed since the bar's last reading; its visible text is read
 * only here, when `withText`).
 * @param {boolean} withText @param {number} [timeoutMs]
 * @returns {Promise<object|null>} the page, or null when the panel did not answer in time
 */
export function requestPage(withText, timeoutMs = 2500) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise(resolve => {
    const done = page => { clearTimeout(timer); waiting.delete(id); resolve(page && typeof page === 'object' ? page : null); };
    const timer = setTimeout(() => done(null), timeoutMs);
    waiting.set(id, done);
    toParent({ type: 'read', id, text: withText === true });
  });
}
