/**
 * Follows the page open in the panel's OWN window (each window has its own panel): a light reading (title, address,
 * selection) on tab events and every 2 seconds while the panel is visible, and a full reading with the visible text on request.
 */
import { readTab } from './page-reader.js';

const POLL_MS = 2000;

/**
 * Pure: a selection the right-click menu reported (it may sit inside a frame the reading cannot see) fills in while the
 * page reading finds none on the same address.
 * @param {{url:string, selection:string}} page @param {{url:string, text:string}|null} pin
 * @returns {object} the page, with the pinned selection when it applies
 */
export function withPinnedSelection(page, pin) {
  return !page.selection && pin?.text && pin.url === page.url ? { ...page, selection: pin.text } : page;
}

/**
 * @param {{windowId:number, onPage:(page:object)=>void}} options onPage: called with the light reading when it changed (or when forced)
 * @returns {{check:(force?:boolean)=>Promise<void>, read:(options?:{withText?:boolean})=>Promise<object|null>, pin:(text:string, url:string)=>void}}
 */
export function createPageWatch({ windowId, onPage }) {
  let pinned = null;
  let last = '';
  let seq = 0;
  let forced = false;
  let timer = 0;

  async function read({ withText = false } = {}) {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (!tab) return null;
    const page = await readTab(tab, { withText });
    if (pinned && (pinned.url !== page.url || page.selection)) pinned = null; // another page, or a selection of its own
    return withPinnedSelection(page, pinned);
  }

  /** Reads the page and reports it when it changed; only the newest of overlapping checks reports, and a forced one stays forced. */
  async function check(force = false) {
    forced = forced || force;
    const mine = ++seq;
    const page = await read();
    if (mine !== seq || !page) return;
    const signature = JSON.stringify(page);
    if (!forced && signature === last) return;
    forced = false;
    last = signature;
    onPage(page);
  }

  const poll = () => {
    clearInterval(timer);
    timer = document.visibilityState === 'visible' ? setInterval(() => check(), POLL_MS) : 0; // the selection has no event we can listen to
  };
  document.addEventListener('visibilitychange', () => { poll(); if (document.visibilityState === 'visible') check(); });
  poll();
  chrome.tabs.onActivated.addListener(info => { if (info.windowId === windowId) check(); });
  chrome.tabs.onUpdated.addListener((id, change, tab) => {
    if (tab.windowId === windowId && tab.active && (change.status === 'complete' || change.url || change.title)) check();
  });

  return { check, read, pin: (text, url) => { pinned = text ? { text, url } : null; } };
}
