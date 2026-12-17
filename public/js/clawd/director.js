/**
 * Decides which Clawd animation plays next. A status change never cuts an animation: the current loop finishes its cycle, the
 * outro returns to the rest pose, then the wanted animation starts. A new wish counts only after it stays DEBOUNCE_MS, so a
 * short tool call does not make Clawd thrash; a one-shot (cheer / worry) is queued and plays at the next rest.
 */
import { ANIMS } from './anims.js';

export const DEBOUNCE_MS = 700;

/**
 * @param {{play:(segment:Array, next:()=>void)=>(()=>void), onStart:()=>void, onRest:()=>void, blocked:()=>boolean}} io
 *   play draws a segment and returns its stop; onStart: an animation begins from rest; onRest: nothing left to play;
 *   blocked: something that must not be cut (the stretch) is playing
 * @returns {{want:(key:string|null)=>void, shot:(key:string)=>void, resume:()=>boolean, stop:()=>void, state:()=>{phase:string, current:string|null, wanted:string|null}}}
 */
export function createDirector({ play, onStart, onRest, blocked }) {
  let current = null; // animation playing, null at rest
  let phase = 'rest';
  let wanted = null;
  let pending;
  let queued = null; // a one-shot waiting for the rest pose
  let oneShot = false;
  let timer = 0;
  let cancel = () => {};

  const run = (next) => { phase = next; cancel = play(ANIMS[current][next], () => after(next)); };
  function start(key, shot) {
    onStart();
    current = key;
    oneShot = shot;
    run(ANIMS[key].once ? 'once' : 'intro');
  }
  function settle() {
    current = null;
    phase = 'rest';
    if (queued) { const key = queued; queued = null; start(key, true); } else if (wanted) start(wanted, false); else onRest();
  }
  function after(done) {
    if (done === 'outro' || done === 'once') { settle(); return; }
    const stay = oneShot ? done === 'intro' : wanted === current; // a one-shot loops once, a status loops while it holds
    run(stay ? 'loop' : 'outro');
  }
  function resume() {
    if (phase !== 'rest' || blocked() || (!queued && !wanted)) return false;
    settle();
    return true;
  }

  return {
    /** @param {string|null} key the animation the status asks for; null = stand still */
    want(key) {
      if (key === pending) return;
      pending = key;
      clearTimeout(timer);
      const apply = () => { wanted = key; resume(); };
      if (key === null) apply(); else timer = setTimeout(apply, DEBOUNCE_MS);
    },
    /** @param {string} key a one-shot animation to play at the next rest pose */
    shot(key) { queued = key; resume(); },
    resume,
    stop() { clearTimeout(timer); cancel(); current = null; phase = 'rest'; wanted = null; pending = undefined; queued = null; },
    state: () => ({ phase, current, wanted }),
  };
}
