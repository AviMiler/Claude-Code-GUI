/**
 * Claude's crab mascot (the sidebar brand and the still sprite of Clawd on the composer, clawd/perch.js). It stands still
 * and plays one move from crab-moves.js on a click, when Claude starts waiting for the user (jump) or finishes (celebrate),
 * through inline transforms frame by frame (css/animations.css holds the static part styles). The shape is Claude Desktop's Clawd rest pose (clawd/clawd-laptop.js frame 0) at
 * 1.5 units per Clawd pixel: a 8 x 6 body, 2 x 2 arms at mid height, four 1-pixel legs, 1-pixel eyes.
 */
import { MOVES, CLICK_MOVES, STEP_MS } from './crab-moves.js';

const SVG = '<svg viewBox="0 0 18 12" shape-rendering="crispEdges" fill="currentColor">'
  + '<rect class="c-shadow" x="3" y="11.6" width="12" height="1"/>'
  + '<g class="c-all"><g class="c-body"><rect x="3" y="0" width="12" height="9"/>'
  + '<rect class="c-arm c-arm-l" x="0" y="3" width="3" height="3"/><rect class="c-arm c-arm-r" x="15" y="3" width="3" height="3"/>'
  + '<g class="c-eyes" fill="#000"><rect x="4.5" y="1.5" width="1.5" height="1.5"/><rect x="12" y="1.5" width="1.5" height="1.5"/></g></g>'
  + '<rect class="c-leg c-leg-a c-ll" x="3" y="9" width="1.5" height="3"/><rect class="c-leg c-leg-b c-ll" x="6" y="9" width="1.5" height="3"/>'
  + '<rect class="c-leg c-leg-b c-lr" x="10.5" y="9" width="1.5" height="3"/><rect class="c-leg c-leg-a c-lr" x="13.5" y="9" width="1.5" height="3"/></g>'
  + '<g class="c-poof"><rect class="pd" x="-2" y="10" width="1" height="1"/><rect class="pd" x="19" y="10" width="1" height="1"/>'
  + '<rect class="pw" x="-3.5" y="10.5" width="2" height="1"/><rect class="pw" x="19.5" y="10.5" width="2" height="1"/></g></svg>';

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

/** Plays one of the moves a click picks (a still crab only). @param {Element} node */
export function playRandom(node) {
  play(node, CLICK_MOVES[Math.floor(Math.random() * CLICK_MOVES.length)]);
}

/**
 * @param {string} [className] Extra class names (the callers pass `still`: every crab stands still now).
 * @returns {HTMLSpanElement} A still crab; a click plays a random move.
 * @example row.append(crab('still'))
 */
export function crab(className = '') {
  const span = document.createElement('span');
  span.className = `icon crab ${className}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = SVG;
  span.addEventListener('click', () => playRandom(span));
  return span;
}

/** @param {Element|null|undefined} node A crab. @param {string} state idle|writing|waiting: a jump when waiting starts, a celebration after writing */
export function setCrabState(node, state) {
  if (!node) return;
  const prev = node._st;
  node._st = state;
  if (state === 'waiting' && prev !== 'waiting') play(node, 'jump');
  else if (prev === 'writing' && state === 'idle') play(node, 'celebrate');
}
