/** Hand-drawn Clawd animations "think" (looks up, gray dots and a "?") and "wave" (waves an arm, gray "!"): frame lists for build.js. */
import { pose } from './kit.js';

const DOT = [[22, -2, 2, 2], [26, -4, 2, 2], [30, -6, 2, 2]];
const QUESTION = [[23, -7, 3, 1], [22, -6, 1, 1], [26, -6, 1, 1], [26, -5, 1, 1], [25, -4, 1, 1], [24, -3, 1, 1], [24, -1, 1, 1]];
const BANG = [[26, -7, 1, 4], [26, -2, 1, 1]];
const gray = rects => rects.map(rect => ['g', rect]);

/** 36 frames: 0-5 look up and raise a hand to the chin, 6-29 loop (dots build up, the eyes wander, "?"), 30-35 back to rest. */
export function think() {
  const up = { ex: 2, ey: -2, armR: 'half' };
  const frames = [
    pose(), pose({ ey: -1 }), pose({ ex: 1, ey: -2, dy: -1 }), pose({ ex: 2, ey: -2, armR: 'half' }), pose({ ...up, marks: gray(DOT.slice(0, 1)) }), pose({ ...up, marks: gray(DOT.slice(0, 1)) }),
  ];
  for (let t = 0; t < 24; t++) {
    const dots = t < 2 ? 0 : t < 6 ? 1 : t < 10 ? 2 : t < 20 ? 3 : 0;
    const eyes = t < 10 ? { ex: 2, ey: -2 } : t < 15 ? { ex: 0, ey: -2 } : t < 20 ? { ex: -2, ey: -1 } : { ex: 2, ey: -2 };
    frames.push(pose({ ...eyes, armR: 'half', dy: t === 10 ? -1 : 0, marks: gray(t >= 20 ? QUESTION : DOT.slice(0, dots)) }));
  }
  frames.push(pose({ ex: 1, ey: -2, armR: 'half' }), pose({ ey: -1, armR: 'half' }), pose({ ey: -1 }), pose({ dy: 1 }), pose(), pose());
  return frames;
}

/** 25 frames: 0-4 startle and raise an arm, 5-20 loop (the arm waves, "!" blinks, small hops), 21-24 arm down. */
export function wave() {
  const alert = { eyeH: 3, ex: 2 };
  const frames = [pose(), pose({ ...alert, dy: -1 }), pose({ ...alert, armR: 'half' }), pose({ ...alert, armR: 'up' }), pose({ ...alert, armR: 'up', marks: gray(BANG) })];
  for (let t = 0; t < 16; t++) {
    const lean = t % 4 >= 2;
    frames.push(pose({ ...alert, armR: lean ? 'lean' : 'up', dy: lean ? -1 : 0, marks: gray(t % 8 < 4 ? BANG : []) }));
  }
  frames.push(pose({ ex: 2, armR: 'half' }), pose({ ex: 1, dy: 1 }), pose(), pose());
  return frames;
}
