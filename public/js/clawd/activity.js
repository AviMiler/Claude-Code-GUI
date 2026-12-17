/** What each session's turn is doing right now (starting, thinking, writing, tool, waiting, stalled) and how it ended; the working line reports it, Clawd's perch listens. */
const kinds = new Map(); // session id -> kind
const listeners = new Set();

/** @param {string} id session id @param {string} kind what the turn does now */
export function noteActivity(id, kind) {
  if (kinds.get(id) === kind) return;
  kinds.set(id, kind);
  for (const listen of listeners) listen({ id, kind });
}

/** @param {string} id session id @param {'done'|'error'|'stopped'} end how the turn ended */
export function endActivity(id, end) {
  kinds.delete(id);
  for (const listen of listeners) listen({ id, end });
}

/** @param {string|null} id @returns {string|null} the last reported kind of a running turn */
export const activityOf = id => kinds.get(id) ?? null;

/** @param {(event:{id:string, kind?:string, end?:string})=>void} listen @returns {()=>void} stop listening */
export function onActivity(listen) {
  listeners.add(listen);
  return () => listeners.delete(listen);
}
