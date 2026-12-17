/**
 * Clawd perched on the main composer's top edge, like Claude Desktop's start card. It plays an animation for what the open
 * session is doing (anims.js: thinking, writing, tool, waiting for approval, stalled), a cheer when a turn ends well and a worried
 * shake when it fails (director.js sequences them); idle it stands still and now and then plays one of its moves or Desktop's
 * stretch; after a long idle it snoozes. A click plays a move (crab.js) or wakes it. Reduced motion: one still frame per status.
 */
import { crab, playRandom } from '../crab.js';
import { createClawdSvg, playFrames } from './clawd-player.js';
import { STRETCH } from './clawd-stretch.js';
import { SNOOZE } from './clawd-snooze.js';
import { ANIMS, SHOT_FOR_END, animFor } from './anims.js';
import { createDirector } from './director.js';
import { activityOf, onActivity } from './activity.js';

const SNOOZE_IN = [0, 9];
const SNOOZE_LOOP = [10, 54];
const IDLE_MIN_MS = 20000;
const IDLE_SPREAD_MS = 25000;
const SNOOZE_AFTER_MS = 4 * 60 * 1000;

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let perch = null;

function createPerch() {
  const root = document.createElement('span');
  root.className = 'clawd-perch';
  root.setAttribute('aria-hidden', 'true');
  const sprite = crab('still');
  const { svg, show } = createClawdSvg();
  root.append(svg, sprite);
  const self = { root, sprite, sessionId: null, mode: 'idle', running: false, waiting: false, cancel: () => {}, idleTimer: 0, idleSince: Date.now() };

  const director = createDirector({
    play: ([table, from, to], next) => { root.dataset.anim = 'on'; return playFrames(frame => show(table, frame), from, to, next); },
    onStart() { self.cancel(); clearTimeout(self.idleTimer); self.mode = 'clawd'; },
    onRest: () => settleIdle(),
    blocked: () => self.mode === 'stretch',
  });
  const animate = (anim, [from, to], next) => {
    self.cancel();
    root.dataset.anim = 'on';
    self.cancel = playFrames(frame => show(anim, frame), from, to, next);
  };
  function settleIdle() {
    self.cancel();
    self.cancel = () => {};
    self.mode = 'idle';
    root.dataset.anim = '';
    self.idleSince = Date.now();
    scheduleIdle();
  }
  const rest = () => { if (!director.resume()) settleIdle(); };
  const snooze = () => { self.mode = 'snooze'; animate(SNOOZE, SNOOZE_IN, function zzz() { animate(SNOOZE, SNOOZE_LOOP, zzz); }); };

  function scheduleIdle() {
    clearTimeout(self.idleTimer);
    if (reduced()) return;
    self.idleTimer = setTimeout(() => {
      if (self.mode !== 'idle') return;
      if (document.hidden) { scheduleIdle(); return; }
      if (Date.now() - self.idleSince > SNOOZE_AFTER_MS) { snooze(); return; }
      if (Math.random() < 0.35) { self.mode = 'stretch'; animate(STRETCH, [0, STRETCH.frames - 1], rest); return; }
      playRandom(sprite);
      scheduleIdle();
    }, IDLE_MIN_MS + Math.random() * IDLE_SPREAD_MS);
  }

  /** Follows the open session: the animation its status asks for (a still frame under reduced motion). */
  function follow() {
    const key = animFor({ running: self.running, waiting: self.waiting, kind: activityOf(self.sessionId) });
    if (!reduced()) { director.want(key); return; }
    director.stop();
    self.cancel();
    root.dataset.anim = key ? 'on' : '';
    if (key) show(...ANIMS[key].still);
  }
  /** @param {string|null} id @param {boolean} running @param {boolean} waiting */
  self.set = (id, running, waiting) => {
    self.sessionId = id;
    self.running = running;
    self.waiting = waiting;
    follow();
  };
  onActivity(({ id, end }) => {
    if (id !== self.sessionId) return;
    if (end && SHOT_FOR_END[end] && !reduced()) director.shot(SHOT_FOR_END[end]);
    else if (!end) follow();
  });
  root.addEventListener('click', () => { if (self.mode === 'snooze') rest(); self.idleSince = Date.now(); });
  scheduleIdle();
  return self;
}

/**
 * Keeps the perched Clawd on the main composer and in step with the open session (called on every refresh).
 * @param {{id?:string, status?:string, pendingPermissions?:unknown[]}|null|undefined} session the open session; none = the welcome page
 */
export function syncPerch(session) {
  const composer = document.querySelector('#composer-area > .composer');
  if (!composer) return;
  perch ??= createPerch();
  if (perch.root.parentElement !== composer) composer.prepend(perch.root);
  const waiting = Boolean(session?.pendingPermissions?.length);
  perch.set(session?.id ?? null, session?.status === 'running' && !waiting, waiting);
}
