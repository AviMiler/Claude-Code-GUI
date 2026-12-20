/** Pure rules of the live "הצגת תמלול" modal: what changed between two reads, throttling, stale-response guard, stick-to-bottom (no DOM). */

/** @param {object[]} items @returns {string[]} one comparable signature per item */
export const itemSignatures = items => items.map(item => JSON.stringify(item));

/**
 * @param {string[]} prev signatures drawn now @param {string[]} next signatures just read
 * @returns {{mode:'none'|'append'|'redraw', from:number}} none: same; append: only `next` from `from` is new; redraw: draw all again (shrunk, changed, or nothing drawn yet)
 */
export function planUpdate(prev, next) {
  if (!prev.length) return { mode: next.length ? 'redraw' : 'none', from: 0 };
  if (next.length < prev.length || prev.some((sig, index) => sig !== next[index])) return { mode: 'redraw', from: 0 };
  return next.length === prev.length ? { mode: 'none', from: prev.length } : { mode: 'append', from: prev.length };
}

/**
 * Runs `fn` at most once per `ms`: the first call goes now, calls inside the window collapse into one trailing run.
 * @param {()=>void} fn @param {number} ms @param {{now:()=>number, set:(fn:()=>void, ms:number)=>any, clear:(id:any)=>void}} timers injectable for tests
 * @returns {{call:()=>void, cancel:()=>void}}
 */
export function makeThrottle(fn, ms, timers = { now: Date.now, set: setTimeout, clear: clearTimeout }) {
  let last = -Infinity;
  let pending = null;
  const run = () => { pending = null; last = timers.now(); fn(); };
  return {
    call() {
      if (pending !== null) return;
      const wait = last + ms - timers.now();
      if (wait <= 0) run(); else pending = timers.set(run, wait);
    },
    cancel() { if (pending !== null) timers.clear(pending); pending = null; },
  };
}

/** @returns {{next:()=>number, isLatest:(token:number)=>boolean}} a response is used only when its token is still the newest request's */
export function makeLatest() {
  let latest = 0;
  return { next: () => ++latest, isLatest: token => token === latest };
}

/** @param {{scrollTop:number, scrollHeight:number, clientHeight:number}} box @param {number} slack pixels from the end that still count as the end */
export const isAtBottom = (box, slack = 40) => box.scrollHeight - box.scrollTop - box.clientHeight <= slack;
