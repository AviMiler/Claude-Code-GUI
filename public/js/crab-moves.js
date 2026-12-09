/**
 * The crab's one-shot moves, ported from Claude Code's own mascot (Clawd, the terminal sprite): the same 15 sequences,
 * frame for frame. A frame is {pose, offset, x, poof, shadow}: `offset` is rows below the rest position (negative = above,
 * 3 = fully hidden), `x` columns sideways (9 = the full width), `poof` a puff on both sides while crouched,
 * `shadow` a ground line; a pose is {eyes, arms, feet} or {facing: degrees} for a turn. One frame lasts STEP_MS.
 */
export const STEP_MS = 60;
const ROW = 3; // Clawd's sprite is 9 columns by 3 rows; a row is also the crouch / hide step

const pose = (eyes, arms = 'down', feet = 'both') => ({ eyes, arms, feet });
const DEFAULT = pose('open');
const frames = (p, n = 1, extra = {}) => Array.from({ length: n }, () => ({ pose: p, offset: 0, ...extra }));
const crouch = () => [...frames(DEFAULT, 1, { offset: 1, poof: 'dot' }), ...frames(DEFAULT, 1, { offset: 1, poof: 'wave' })];
const turn = (angles, shadow) => angles.map((a) => ({ pose: { facing: a }, offset: 0, shadow }));
const REST = { pose: DEFAULT, offset: 0 };
const BLINK = [...frames(pose('closed')), REST];
const UP = pose('open', 'up');
const LEFT = pose('left');
const RIGHT = pose('right');

const jump = [...crouch(), ...frames(UP, 3), ...frames(DEFAULT), ...crouch(), ...frames(UP, 3), ...frames(DEFAULT)];

/** @type {Record<string, object[]>} */
export const MOVES = {
  jump,
  look: [...frames(RIGHT, 5), ...frames(LEFT, 5), ...frames(DEFAULT)],
  celebrate: [...jump, ...frames(DEFAULT, 3, { offset: 1 })],
  skip: [
    ...frames(DEFAULT, 1, { offset: 1, x: -9 }), ...frames(UP, 2, { x: -6 }), ...frames(DEFAULT, 1, { x: -6 }), ...frames(DEFAULT, 1, { offset: 1, x: -6 }),
    ...frames(UP, 2, { x: -3 }), ...frames(DEFAULT, 1, { x: -3 }), ...frames(DEFAULT, 1, { offset: 1, x: -3 }),
    ...frames(UP, 2), ...crouch(), ...frames(DEFAULT)],
  spin: [...frames(LEFT, 2), ...frames(RIGHT, 2), ...frames(LEFT, 2), ...frames(UP, 3), ...frames(DEFAULT)],
  peekaboo: [
    ...frames(DEFAULT, 1, { offset: ROW }), ...frames(DEFAULT, 3, { offset: 2 }), ...frames(RIGHT, 3, { offset: 2 }), ...frames(LEFT, 3, { offset: 2 }),
    ...frames(DEFAULT, 2, { offset: 2 }), ...frames(DEFAULT, 1, { offset: 1 }), ...frames(UP, 4), ...frames(DEFAULT, 2), ...BLINK],
  drop: [...frames(UP, 1, { offset: -ROW }), ...frames(UP, 2, { offset: -2 }), ...frames(UP, 2, { offset: -1 }), ...frames(UP), ...crouch(), ...frames(DEFAULT, 3), ...BLINK],
  waddle: [
    ...frames(RIGHT, 1, { x: -9 }),
    ...[-6, -5, -4, -3, -2, -1].flatMap((x) => frames(pose('right', 'down', x % 2 === 0 ? 'left' : 'right'), 2, { x })),
    ...frames(RIGHT, 2), ...frames(DEFAULT, 2), ...BLINK],
  peek: [
    ...frames(RIGHT, 1, { x: -9 }), ...frames(RIGHT, 5, { x: -6 }), ...frames(RIGHT, 3, { x: -9 }), ...frames(RIGHT, 4, { x: -5 }),
    ...frames(UP, 2, { x: -3 }), ...frames(UP, 2), ...crouch(), REST],
  wink: [...frames(pose('wink'), 5), REST],
  boop: [
    ...frames(pose('closed'), 1, { offset: 1, poof: 'dot' }), ...frames(pose('closed'), 2, { offset: 1, poof: 'wave' }),
    ...frames(LEFT, 4), ...frames(DEFAULT, 2), ...BLINK],
  tap: [
    ...frames(pose('open', 'down', 'left'), 2), ...frames(pose('open', 'down', 'right'), 2), ...frames(pose('open', 'down', 'left'), 2),
    ...frames(pose('open', 'down', 'right'), 2), ...frames(pose('open', 'down', 'left')), ...frames(pose('open', 'down', 'right')), ...frames(UP, 3), REST],
  sneeze: [...frames(pose('closed', 'up'), 4), ...frames(pose('closed'), 2, { offset: 1, poof: 'wave' }), ...frames(pose('closed'), 2), ...frames(DEFAULT, 2), ...BLINK],
  turn: [...turn([12, 30, 55, 75, 90]), ...turn([105, 125, 150, 180]), ...turn([210, 235, 255, 270]), ...turn([285, 305, 330, 348]), REST],
  'coin-hop': [
    ...frames(DEFAULT, 2, { offset: 1 }), ...frames(UP, 1, { shadow: 'wide' }), ...turn([55, 90, 125, 180], 'narrow'), ...turn([235, 270, 305], 'narrow'),
    ...frames(UP, 1, { shadow: 'wide' }), ...crouch(), REST],
};

/** Moves that begin at rest in place (the others slide in from the side); a click picks one of these, like Clawd's. */
export const CLICK_MOVES = Object.keys(MOVES).filter((k) => (MOVES[k][0].x ?? 0) === 0);
