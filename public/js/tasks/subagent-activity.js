/** What a subagent did so far, read from the session items the browser already holds (items whose `parent` is the task's tool call; pure, no DOM). */

const TEXT_CHARS = 600;

/**
 * @param {object[]} items the session's items (may be empty or not loaded) @param {string|undefined} toolUseId the task's tool call
 * @param {number} limit how many of the latest tool calls to return
 * @returns {{total:number, failed:number, recent:{name:string, input:object, state:'running'|'done'|'error'}[], lastText:string}|null}
 *   null when the task has no tool call id or nothing of it is in the items
 */
export function collectActivity(items, toolUseId, limit = 8) {
  if (!toolUseId || !items?.length) return null;
  const tools = [];
  const results = new Map(); // tool call id -> isError
  let lastText = '';
  for (const item of items) {
    if (item.parent !== toolUseId) continue;
    if (item.kind === 'tool') tools.push(item);
    else if (item.kind === 'tool-result') results.set(item.toolUseId, item.isError);
    else if (item.kind === 'text') lastText = item.text;
  }
  if (!tools.length && !lastText) return null;
  const state = tool => (!results.has(tool.id) ? 'running' : results.get(tool.id) ? 'error' : 'done');
  const recent = tools.slice(-limit).map(tool => ({ name: tool.name, input: tool.input || {}, state: state(tool) }));
  return { total: tools.length, failed: tools.filter(tool => state(tool) === 'error').length, recent,
    lastText: lastText.length > TEXT_CHARS ? `${lastText.slice(0, TEXT_CHARS)}…` : lastText };
}
