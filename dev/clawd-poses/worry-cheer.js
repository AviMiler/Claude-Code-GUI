/** Hand-drawn Clawd animations "worry" (a trembling startle with a falling sweat drop), "cheer" (two hops and a dance with sparks) and the "turn" into the walk: frame lists for build.js. */
import { pose, drop, spark } from './kit.js';

/** 22 frames: 0-3 startle with both hands up, 4-15 loop (trembles, eyes dart, a drop falls), 16-21 calm down. */
export function worry() {
  const scared = { armL: 'half', armR: 'half', eyeH: 3 };
  const frames = [pose(), pose({ eyeH: 3, dy: -1 }), pose({ ...scared, dx: 1 }), pose({ ...scared, dx: -1, marks: drop(26, -3) })];
  for (let t = 0; t < 12; t++) {
    frames.push(pose({ ...scared, dx: t % 2 ? 1 : -1, ex: Math.floor(t / 3) % 2 ? -2 : 2, marks: drop(26, -3 + (t % 4) * 2) }));
  }
  frames.push(pose({ ...scared, dx: 1 }), pose({ ...scared, dx: 0, ex: 1 }), pose({ armL: 'half', armR: 'half', eyeH: 3 }), pose({ armL: 'half', armR: 'half', ex: 1 }), pose({ dy: 1 }), pose());
  return frames;
}

/** 30 frames: 0-9 crouch and hop with both arms up, 10-21 dance (arms alternate, sway), 22-29 a higher hop and land. */
export function cheer() {
  const hop = (dy, marks = []) => pose({ dy, armL: 'up', armR: 'up', eyeH: dy < -2 ? 1 : 2, marks });
  const sparks = [...spark(-2, -3), ...spark(27, -5)];
  const frames = [pose(), pose({ dy: 1 }), pose({ dy: 1, armL: 'half', armR: 'half' }), hop(-2), hop(-4, sparks), hop(-5, [...sparks, ...spark(12, -6)]), hop(-4, spark(27, -5)), hop(-2), pose({ dy: 1 }), pose()];
  for (let t = 0; t < 12; t++) {
    const left = Math.floor(t / 3) % 2 === 0;
    frames.push(pose({ dx: left ? -1 : 1, dy: t % 3 === 0 ? -1 : 0, armL: left ? 'up' : 'down', armR: left ? 'down' : 'up', eyeH: t % 3 === 0 ? 1 : 2, ex: left ? -1 : 1 }));
  }
  frames.push(pose({ dy: 1 }), hop(-2), hop(-4, [...spark(-2, -2), ...spark(27, -4)]), hop(-5, [...spark(-2, -3), ...spark(27, -5), ...spark(24, -6)]), hop(-3, spark(27, -4)), pose({ dy: 1 }), pose({ dy: 1, armL: 'half', armR: 'half' }), pose());
  return frames;
}

/** 2 frames: the rest pose, then the first step of Desktop's walk (eyes to the side, left side shaded, short arms; the legs stay put). */
export function turn() {
  const side = pose({ ex: 2, armL: 'out', armR: 'out' });
  side.d.push([4, 0, 3, 12], [1, 4, 3, 4]);
  return [pose(), side];
}
