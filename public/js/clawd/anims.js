/** Clawd's animations by name (each a table with intro / loop / outro segments, or one `once` segment) and which one a session status plays. */
import { LAPTOP } from './clawd-laptop.js';
import { THINK } from './clawd-think.js';
import { WALK } from './clawd-walk.js';
import { TURN } from './clawd-turn.js';
import { WAVE } from './clawd-wave.js';
import { WORRY } from './clawd-worry.js';
import { CHEER } from './clawd-cheer.js';

/**
 * A segment is [table, firstFrame, lastFrame]; first > last plays backwards. Every animation starts and ends on the shared rest
 * pose, except the walk, whose intro and outro are the 2-frame TURN (rest pose <-> the first step of Desktop's walk).
 * `still` is the one frame shown under reduced motion.
 */
export const ANIMS = {
  laptop: { intro: [LAPTOP, 0, 16], loop: [LAPTOP, 17, 34], outro: [LAPTOP, 35, 42], still: [LAPTOP, 20] },
  think: { intro: [THINK, 0, 5], loop: [THINK, 6, 29], outro: [THINK, 30, 35], still: [THINK, 27] },
  walk: { intro: [TURN, 0, 1], loop: [WALK, 0, 7], outro: [TURN, 1, 0], still: [WALK, 3] },
  wave: { intro: [WAVE, 0, 4], loop: [WAVE, 5, 20], outro: [WAVE, 21, 24], still: [WAVE, 8] },
  worry: { intro: [WORRY, 0, 3], loop: [WORRY, 4, 15], outro: [WORRY, 16, 21], still: [WORRY, 6] },
  cheer: { once: [CHEER, 0, CHEER.frames - 1], still: [CHEER, 5] },
};

/** The one-shot a turn's end plays (a stopped turn plays none). */
export const SHOT_FOR_END = { done: 'cheer', error: 'worry' };

/**
 * @param {{running:boolean, waiting:boolean, kind:string|null}} status the open session: a turn running, a permission pending,
 *   and what the working line reports (activity.js)
 * @returns {string|null} the looping animation to show, or null for standing still
 */
export function animFor({ running, waiting, kind }) {
  if (waiting) return 'wave';
  if (!running) return null;
  if (kind === 'writing') return 'laptop';
  if (kind === 'tool') return 'walk';
  if (kind === 'stalled') return 'worry';
  return 'think'; // starting, thinking, or nothing reported yet
}
