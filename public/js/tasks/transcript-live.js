/** Keeps the open transcript modal current while its subagent runs: re-reads on task events (throttled) and on a slow safety timer, once more when the task ends, nothing after stop(). */
import { makeThrottle, makeLatest } from './transcript-live-logic.js';

const THROTTLE_MS = 1000;
const SAFETY_MS = 4000;

/**
 * @param {{read:()=>Promise<object[]>, getTask:()=>object, draw:(task:object, picked:object[], running:boolean)=>void, isOpen:()=>boolean,
 *   listen:(onEvent:()=>void)=>(()=>void), timers?:object, safetyMs?:number}} deps listen returns its own unlisten
 * @returns {{start:()=>Promise<void>, stop:()=>void}} start reads once, then follows while the task runs
 */
export function followTranscript({ read, getTask, draw, isOpen, listen, timers, safetyMs = SAFETY_MS }) {
  const latest = makeLatest();
  const clock = timers || { now: Date.now, set: setTimeout, clear: clearTimeout, setEvery: setInterval, clearEvery: clearInterval };
  let unlisten = null;
  let safety = null;
  let running = false;
  async function refresh() {
    const token = latest.next();
    const picked = await read();
    if (!isOpen() || !latest.isLatest(token)) return; // closed meanwhile, or a newer read is on its way
    running = getTask().status === 'running';
    draw(getTask(), picked, running);
    if (!running) stop(); // this read was the last one: the end state is on screen
  }
  const throttled = makeThrottle(refresh, THROTTLE_MS, clock);
  function stop() {
    throttled.cancel();
    if (safety !== null) clock.clearEvery(safety);
    safety = null;
    if (unlisten) unlisten();
    unlisten = null;
  }
  function onEvent() {
    if (!isOpen()) return stop();
    if (getTask().status === 'running') throttled.call(); else if (running) refresh(); // it just ended: one last read now
  }
  return {
    async start() {
      await refresh();
      if (!running || !isOpen() || unlisten) return;
      unlisten = listen(onEvent);
      safety = clock.setEvery(() => (isOpen() ? throttled.call() : stop()), safetyMs);
    },
    stop,
  };
}
