/** The DOM-free part of a hook row (hook-row.js): its result label and state, and its duration text. */

/** Hebrew result label and the row's data-state (ok | blocked | failed). */
export function hookState(item) {
  if (item.outcome === 'success') return { label: 'הצליח', state: 'ok' };
  if (item.exitCode === 2) return { label: 'חסם', state: 'blocked' };
  if (item.outcome === 'cancelled') return { label: 'בוטל', state: 'failed' };
  return { label: 'נכשל', state: 'failed' };
}

export const formatDuration = ms => (ms < 1000 ? `${Math.round(ms)} מ״ש` : `${(ms / 1000).toFixed(1)} שנ׳`);

