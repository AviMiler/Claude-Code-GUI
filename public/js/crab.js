/**
 * Claude's crab mascot. `data-state` says what Claude is doing, `data-b` (1..3) which of that state's three behaviors
 * plays; the behavior is re-rolled at random on every state change and every few seconds while a state loops.
 * Every change plays a short squash-and-pop (class .swap) so the switch reads as a move, not a cut.
 * All motion is CSS in css/animations.css.
 */
import { MOVES, CLICK_MOVES, STEP_MS } from './crab-moves.js';

const BEHAVIORS = 3;
const REROLL_MS = 5000;
const ONE_SHOT = new Set(['done', 'error', 'stopped']);

const SVG = '<svg viewBox="0 0 18 12" shape-rendering="crispEdges" fill="currentColor">'
  + '<rect class="c-shadow" x="3" y="11.6" width="12" height="1"/>'
  + '<g class="c-all"><g class="c-body"><rect x="3" y="0" width="12" height="9"/>'
  + '<rect class="c-arm c-arm-l" x="0" y="3" width="3" height="3"/><rect class="c-arm c-arm-r" x="15" y="3" width="3" height="3"/>'
  + '<g class="c-eyes" fill="#1f1f1f"><rect x="5" y="1" width="1" height="2"/><rect x="12" y="1" width="1" height="2"/></g></g>'
  + '<rect class="c-leg c-leg-a c-ll" x="3" y="9" width="1" height="3"/><rect class="c-leg c-leg-b c-ll" x="6" y="9" width="1" height="3"/>'
  + '<rect class="c-leg c-leg-b c-lr" x="11" y="9" width="1" height="3"/><rect class="c-leg c-leg-a c-lr" x="14" y="9" width="1" height="3"/></g>'
  + '<g class="c-poof"><rect class="pd" x="-2" y="10" width="1" height="1"/><rect class="pd" x="19" y="10" width="1" height="1"/>'
  + '<rect class="pw" x="-3.5" y="10.5" width="2" height="1"/><rect class="pw" x="19.5" y="10.5" width="2" height="1"/></g>'
  + '<g class="c-x c-dots"><rect x="13" y="-1.5" width="1" height="1"/><rect x="15" y="-3" width="1" height="1"/><rect x="17" y="-4.5" width="1" height="1"/></g>'
  + '<g class="c-x c-bang"><rect x="16" y="-6" width="1" height="3"/><rect x="16" y="-2" width="1" height="1"/></g>'
  + '<g class="c-x c-q"><rect x="15" y="-6" width="3" height="1"/><rect x="17" y="-5" width="1" height="1"/><rect x="16" y="-4" width="1" height="1"/><rect x="16" y="-2" width="1" height="1"/></g>'
  + '<g class="c-x c-sparks"><rect x="-2" y="-1" width="1" height="1"/><rect x="19" y="-2" width="1" height="1"/><rect x="8" y="-4" width="1" height="1"/></g>'
  + '<g class="c-x c-sweat"><rect x="16" y="1" width="1" height="2"/></g></svg>';

const UNIT = 2;   // svg units per Clawd column
const ROW_UNIT = 1.2;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function parts(node) {
  if (!node._p) {
    const q = (s) => node.querySelector(s);
    node._p = {
      all: q('.c-all'), shadow: q('.c-shadow'), eyes: q('.c-eyes'), eye: [...node.querySelectorAll('.c-eyes rect')],
      arm: [q('.c-arm-l'), q('.c-arm-r')], legL: [...node.querySelectorAll('.c-ll')], legR: [...node.querySelectorAll('.c-lr')], poof: q('.c-poof'),
    };
  }
  return node._p;
}

/** Puts the crab in one frame of a move (see crab-moves.js). */
function paint(node, f) {
  const p = parts(node);
  const facing = f.pose.facing;
  const rad = (facing ?? 0) * Math.PI / 180;
  const sx = facing === undefined ? 1 : Math.max(.12, Math.abs(Math.cos(rad)));
  const off = f.offset;
  const ty = off >= 3 ? 13 : off > 0 ? off * ROW_UNIT : off * 5.4;
  const sy = off > 0 && off < 3 ? 1 - .1 * off : 1;
  const tx = (f.x ?? 0) * UNIT;
  p.all.style.transform = `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`;
  p.shadow.style.transform = `translateX(${tx}px) scaleX(${f.shadow === 'narrow' ? .4 : 1})`;
  p.shadow.style.opacity = f.shadow ? .4 : '';
  p.poof.dataset.k = f.poof && off > 0 ? f.poof : '';
  const { eyes = 'open', arms = 'down', feet = 'both' } = f.pose;
  const front = facing === undefined || Math.cos(rad) > 0;
  p.eyes.style.opacity = front ? '' : 0;
  p.eyes.style.transform = facing === undefined ? '' : `translateX(${(3 * Math.sin(rad)).toFixed(2)}px)`;
  p.eye.forEach((e, i) => {
    const shut = eyes === 'closed' || (eyes === 'wink' && i === 0);
    e.style.transform = shut ? 'scaleY(.15)' : eyes === 'left' ? 'translateX(-1px)' : eyes === 'right' ? 'translateX(1px)' : '';
  });
  p.arm.forEach((a, i) => { a.style.transform = arms === 'up' ? `translateY(-3px) rotate(${i ? -35 : 35}deg)` : ''; });
  const lift = 'translateY(-.6px) scaleY(.45)';
  p.legL.forEach((l) => { l.style.transform = feet === 'right' ? lift : ''; });
  p.legR.forEach((l) => { l.style.transform = feet === 'left' ? lift : ''; });
}

function clear(node) {
  const p = parts(node);
  for (const e of [p.all, p.shadow, p.eyes, ...p.eye, ...p.arm, ...p.legL, ...p.legR]) { e.style.transform = ''; e.style.opacity = ''; }
  p.poof.dataset.k = '';
  node.classList.remove('seq');
}

/** Plays a move once (a still crab then stands as before); a move already playing is left to finish. */
function play(node, name) {
  if (node._playing || reduced()) return;
  const seq = MOVES[name];
  let i = 0;
  node._playing = true;
  node.classList.add('seq');
  const tick = () => {
    if (i >= seq.length) { clear(node); node._playing = false; return; }
    paint(node, seq[i++]);
    setTimeout(tick, STEP_MS);
  };
  tick();
}

function playRandom(node) {
  play(node, CLICK_MOVES[Math.floor(Math.random() * CLICK_MOVES.length)]);
}

function roll(node) {
  const before = Number(node.dataset.b) || 0;
  let next;
  do next = 1 + Math.floor(Math.random() * BEHAVIORS); while (next === before);
  node.dataset.b = next;
  node.classList.remove('swap');
  void node.offsetWidth; // restarts the swap animation when it is still on from the previous change
  node.classList.add('swap');
}

/**
 * @param {string} [className] Extra class names. `still`: the crab stands motionless (like Clawd in Claude Code) and only
 *   plays one move from crab-moves.js when clicked, when Claude asks for the user (jump) or finishes a turn (celebrate).
 * @returns {HTMLSpanElement} A crab in the idle state; a click picks another idle behavior (or plays a move if still).
 * @example row.append(crab('still'))
 */
export function crab(className = '') {
  const span = document.createElement('span');
  span.className = `icon crab ${className}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = SVG;
  if (span.classList.contains('still')) {
    span.addEventListener('click', () => playRandom(span));
    return span;
  }
  span.dataset.state = 'idle';
  roll(span);
  span.addEventListener('click', () => roll(span));
  return span;
}

/** @param {Element|null|undefined} node A crab. @param {string} state idle|starting|thinking|writing|tool|waiting|done|error|stopped */
export function setCrabState(node, state) {
  if (!node) return;
  if (node.classList.contains('still')) {
    const prev = node._st;
    node._st = state;
    if (state === 'waiting' && prev !== 'waiting') play(node, 'jump');
    else if (prev === 'writing' && state === 'idle') play(node, 'celebrate');
    return;
  }
  if (node.dataset.state === state) return;
  node.dataset.state = state;
  roll(node);
}

setInterval(() => {
  for (const node of document.querySelectorAll('.crab:not(.still)')) if (!ONE_SHOT.has(node.dataset.state)) roll(node);
}, REROLL_MS);
