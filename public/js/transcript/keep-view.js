/**
 * Keeps what the user sees when a transcript is drawn again for the same session (a `history` event or a full item
 * reload): which rows are open or closed, and the scroll position (pinned to the end only when it was near the end).
 */

const NEAR_BOTTOM_PX = 140;

/** Identity of a collapsible node that survives a redraw: a tool row, a group (by its first row) or an indexed item. */
export function detailsKey(node) {
  const { toolId, itemIndex } = node.dataset || {};
  if (toolId) return `t:${toolId}`;
  if (itemIndex !== undefined) return `i:${itemIndex}`;
  const first = node.querySelector?.(':scope > .tool-group-rows > [data-tool-id]');
  return first ? `g:${first.dataset.toolId}` : null;
}

/**
 * Call before the transcript is cleared. @param {HTMLElement} scroller @param {HTMLElement} messages
 * @returns {() => void} restore: call after the transcript is drawn again
 */
export function captureView(scroller, messages) {
  const opened = new Map();
  for (const node of messages.querySelectorAll('details')) {
    const key = detailsKey(node);
    if (key) opened.set(key, node.open);
  }
  const top = scroller.scrollTop;
  const pinned = scroller.scrollHeight - top - scroller.clientHeight < NEAR_BOTTOM_PX;
  const edge = scroller.getBoundingClientRect().top;
  const anchor = [...messages.querySelectorAll('[data-item-index]')].find(node => node.getBoundingClientRect().bottom > edge + 1);
  const anchorIndex = anchor?.dataset.itemIndex;
  const anchorOffset = anchor ? anchor.getBoundingClientRect().top - edge : 0;
  return function restore() {
    for (const node of messages.querySelectorAll('details')) {
      const key = detailsKey(node);
      if (key && opened.has(key)) node.open = opened.get(key);
    }
    if (pinned) { scroller.scrollTop = scroller.scrollHeight; return; }
    const same = anchorIndex === undefined ? null : [...messages.querySelectorAll('[data-item-index]')].find(node => node.dataset.itemIndex === anchorIndex);
    if (same) scroller.scrollTop += same.getBoundingClientRect().top - scroller.getBoundingClientRect().top - anchorOffset;
    else scroller.scrollTop = top;
  };
}
