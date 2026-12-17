/**
 * Plays Clawd's Desktop animations (frame tables clawd-*.js) as pixel-art SVG at
 * 12 fps: one path per piece, shown or hidden per frame. Coordinates are half Clawd pixels from the rest pose's top-left.
 */
export const FPS = 12;
const COLOR_CLASS = { b: 'k-b', o: 'k-o', d: 'k-d', g: 'k-g' };
const SVG_NS = 'http://www.w3.org/2000/svg';

/** The visible box every animation fits in: from 3 half pixels left of the rest pose to its laptop, zzz and stretch. */
export const BOX = { x: -3, y: -7, width: 37, height: 23 };

/** @param {string} list frames "a-b,c" @returns {Set<number>} */
function frameSet(list) {
  const set = new Set();
  for (const part of list.split(',')) {
    const [from, to = from] = part.split('-').map(Number);
    for (let t = from; t <= to; t++) set.add(t);
  }
  return set;
}

/** @param {string} rects "x y w h,..." @returns {string} one SVG path drawing them all */
function pathOf(rects) {
  return rects.split(',').map(rect => {
    const [x, y, w, h] = rect.split(' ').map(Number);
    return `M${x} ${y}h${w}v${h}h${-w}z`;
  }).join('');
}

const prepared = new WeakMap();
/** @param {{frames:number, pieces:Array<[string,string,string]>}} anim @returns {{frames:number, pieces:Array<{color:string, d:string, on:Set<number>}>}} */
export function prepare(anim) {
  if (!prepared.has(anim)) {
    prepared.set(anim, { frames: anim.frames, pieces: anim.pieces.map(([color, rects, on]) => ({ color, d: pathOf(rects), on: frameSet(on) })) });
  }
  return prepared.get(anim);
}

/**
 * An SVG that shows one frame of an animation at a time.
 * @returns {{svg:SVGSVGElement, show:(anim:object, frame:number)=>void}}
 */
export function createClawdSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('class', 'clawd-anim');
  let current = null;
  let paths = [];
  function show(anim, frame) {
    const table = prepare(anim);
    if (current !== table) {
      paths = table.pieces.map(piece => {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', piece.d);
        path.setAttribute('class', COLOR_CLASS[piece.color]);
        return path;
      });
      svg.replaceChildren(...paths);
      current = table;
    }
    table.pieces.forEach((piece, i) => { paths[i].style.display = piece.on.has(frame) ? '' : 'none'; });
  }
  return { svg, show };
}

/**
 * Plays frames from..to once at 12 fps (from > to plays backwards); calls next() after the last one. The returned function stops it.
 * @param {(frame:number)=>void} draw @param {number} from @param {number} to @param {()=>void} [next]
 * @returns {()=>void}
 */
export function playFrames(draw, from, to, next) {
  const dir = to >= from ? 1 : -1;
  let frame = from;
  let timer = 0;
  const start = performance.now();
  const step = () => {
    draw(frame);
    if (frame === to) { timer = 0; next?.(); return; }
    frame += dir;
    // Each frame is due at a fixed time from the start, so a late timer never stretches the animation.
    timer = setTimeout(step, Math.max(0, start + Math.abs(frame - from) * 1000 / FPS - performance.now()));
  };
  step();
  return () => clearTimeout(timer);
}
