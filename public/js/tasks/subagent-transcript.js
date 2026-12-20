/** The full conversation of one subagent, picked out of the session items the browser holds (pure, no DOM; items have no per-call times, so no durations). */

/**
 * @param {object[]} items the session's items (may be empty or not loaded) @param {string|undefined} toolUseId the subagent's tool call
 * @returns {object[]} its items in order: its messages, tool calls, results, and those of the agents it started (items whose `parent` chain ends at toolUseId)
 */
export function transcriptItems(items, toolUseId) {
  if (!toolUseId || !items?.length) return [];
  const inside = new Set([toolUseId]); // the agent's own tool call and the tool calls inside it (a nested agent's parent is one of them)
  const picked = [];
  for (const item of items) {
    if (!item.parent || !inside.has(item.parent)) continue;
    if (item.kind === 'tool') inside.add(item.id);
    picked.push(item);
  }
  return picked;
}

/** @returns {{tools:number, texts:number, failed:number}} counts for the dialog title */
export function transcriptCounts(picked) {
  const tools = picked.filter(item => item.kind === 'tool').length;
  return { tools, texts: picked.filter(item => item.kind === 'text').length, failed: picked.filter(item => item.kind === 'tool-result' && item.isError).length };
}
