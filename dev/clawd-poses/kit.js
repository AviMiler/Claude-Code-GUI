/**
 * Dev tool kit for Clawd's hand-drawn animations: builds a pose (rectangles in half Clawd pixels from the rest pose's
 * top-left, the same grid and colours as Desktop's Lottie files) and compiles a list of poses into a frame table.
 */
const BOX = { x: -3, y: -7, width: 37, height: 23 }; // keep in step with public/js/clawd/clawd-player.js
const ORDER = ['g', 'o', 'd', 'b']; // paint order: gray marks, orange, dark orange, black eyes on top
const RIGHT_ARM = {
  down: [[20, 4, 4, 4]], half: [[20, 1, 4, 5]], up: [[20, -2, 4, 8]], lean: [[22, -2, 4, 6], [20, 4, 4, 4]], out: [[20, 4, 3, 4]],
};
const mirror = ([x, y, w, h]) => [24 - x - w, y, w, h];

/**
 * @param {{dx?:number, dy?:number, ex?:number, ey?:number, eyeH?:number, armL?:string, armR?:string, marks?:Array<[string, number[]]>,
 *   extra?:Array<[string, number[]]>}} p dx/dy move the whole crab (negative dy = up); ex/ey move the eyes inside the body; eyeH 1 = shut,
 *   3 = wide; armL/armR are keys of RIGHT_ARM (the left one mirrored); marks are gray rectangles that do not move with the crab
 *   @returns {Record<string, number[][]>} rectangles per colour
 */
export function pose({ dx = 0, dy = 0, ex = 0, ey = 0, eyeH = 2, armL = 'down', armR = 'down', marks = [], extra = [] } = {}) {
  const at = ([x, y, w, h]) => [x + dx, y + dy, w, h];
  const bottom = dy < 0 ? 16 + dy : 16; // a jumping crab lifts its feet, a crouching one shortens its legs
  const legs = [4, 8, 14, 18].map(x => [x + dx, 12 + dy, 2, bottom - 12 - dy]);
  const out = { g: [], o: [at([4, 0, 16, 12]), ...legs, ...RIGHT_ARM[armR].map(at), ...RIGHT_ARM[armL].map(mirror).map(at)], d: [], b: [] };
  out.b.push(at([6 + ex, 2 + ey + (eyeH === 1 ? 1 : 0), 2, eyeH]), at([16 + ex, 2 + ey + (eyeH === 1 ? 1 : 0), 2, eyeH]));
  for (const [color, rect] of [...marks, ...extra.map(([c, r]) => [c, at(r)])]) out[color].push(rect);
  return out;
}

const range = list => {
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    let j = i;
    while (list[j + 1] === list[j] + 1) j++;
    parts.push(j === i ? `${list[i]}` : `${list[i]}-${list[j]}`);
    i = j;
  }
  return parts.join(',');
};

/** @param {Array<Record<string, number[][]>>} frames one pose per frame @returns {{frames:number, pieces:Array<[string,string,string]>}} */
export function compile(frames) {
  const pieces = new Map();
  frames.forEach((frame, t) => {
    for (const color of ORDER) {
      if (!frame[color]?.length) continue;
      for (const [x, y, w, h] of frame[color]) {
        if (x < BOX.x || y < BOX.y || x + w > BOX.x + BOX.width || y + h > BOX.y + BOX.height) throw new Error(`frame ${t}: ${x} ${y} ${w} ${h} outside the box`);
      }
      const key = `${color}|${frame[color].map(rect => rect.join(' ')).join(',')}`;
      if (!pieces.has(key)) pieces.set(key, []);
      pieces.get(key).push(t);
    }
  });
  const sorted = [...pieces].sort(([a], [b]) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  return { frames: frames.length, pieces: sorted.map(([key, on]) => [key[0], key.slice(2), range(on)]) };
}

/** A 3 x 3 half-pixel sweat drop with its top at (x, y). */
export const drop = (x, y) => [['g', [x + 1, y, 1, 1]], ['g', [x, y + 1, 3, 2]]];
/** A plus-shaped spark centred at (x, y). */
export const spark = (x, y) => [['g', [x, y - 1, 1, 3]], ['g', [x - 1, y, 3, 1]]];
