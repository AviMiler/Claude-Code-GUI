/**
 * The extra detail of a subagent task (task type local_agent), shared by the /tasks panel and the Background tasks pane:
 * its context (bar against the model's window when the server knows one, else just the token count), model, nesting depth,
 * prompt and what it did (latest tool calls and text). A task.usage.tokens of a subagent is its CURRENT context size, not a running total.
 */
import { h, formatTokens } from '../dom.js';
import { buildInfo, contextLevel, percentText, sourceLabel } from '../context/context-info.js';
import { subagentWork } from './subagent-work.js';
import { transcriptButton } from './transcript-dialog.js';

const PROMPT_SHOWN_CHARS = 1000;
const DEFAULT_WARN_PERCENT = 70;
const promptOpen = new Set(); // task ids whose prompt is expanded (kept across redraws, every progress event redraws)

export const isSubagent = task => task.type === 'local_agent';

/**
 * Context line of a subagent. With a window (from the server, estimate or not): a bar and a percentage. Without one (Anthropic
 * models: the window is not known to the server) there is no assumed 200K: only the token count.
 * @param {object} task @returns {HTMLElement|null} null when the CLI has not reported any tokens yet
 */
function contextLine(task) {
  const tokens = task.usage?.tokens;
  if (!tokens) return null;
  if (!task.window) return h('div', { class: 'subagent-context' }, `${formatTokens(tokens)} טוקנים בקונטקסט`);
  const info = buildInfo(tokens, task.window, task.windowSource, Boolean(task.windowEstimate), task.warnPercent || DEFAULT_WARN_PERCENT);
  const fill = h('span', { class: 'subagent-bar-fill', dataset: { level: contextLevel(info) } });
  fill.style.width = `${Math.min(100, info.percent)}%`;
  return h('div', { class: 'subagent-context', title: `חלון: ${sourceLabel(info.source)}` },
    h('span', { class: 'subagent-bar' }, fill),
    `${formatTokens(tokens)} / ${formatTokens(info.window)} (${percentText(info)})${info.isEstimate ? ' · הערכה' : ''}`);
}

function promptBlock(task) {
  if (!task.prompt) return null;
  const long = task.prompt.length > PROMPT_SHOWN_CHARS;
  const details = h('details', { class: 'subagent-prompt' }, h('summary', null, 'הנחיה לסוכן'),
    h('pre', { dir: 'auto' }, long ? `${task.prompt.slice(0, PROMPT_SHOWN_CHARS)}…` : task.prompt));
  details.open = promptOpen.has(task.id);
  details.addEventListener('toggle', () => { if (details.open) promptOpen.add(task.id); else promptOpen.delete(task.id); });
  return details;
}

/**
 * @param {object} task a local_agent task (task-tracker shape) @param {object[]} [items] the session's items (what the agent did, subagent-work.js) @param {string|null} [sessionId] the session (its transcript is read from the CLI's file)
 * @returns {HTMLElement} the detail block
 */
export function subagentDetail(task, items = [], sessionId = null) {
  const tags = [task.model ? h('span', { class: 'badge', dir: 'ltr', title: 'המודל של הסוכן' }, task.model) : null,
    task.spawnDepth > 1 ? h('span', { class: 'badge', title: 'סוכן שהופעל על ידי סוכן אחר' }, `רמה ${task.spawnDepth}`) : null].filter(Boolean);
  return h('div', { class: 'subagent-detail', dataset: { depth: Math.max(1, task.spawnDepth || 1) } },
    tags.length ? h('div', { class: 'subagent-tags' }, ...tags) : null, contextLine(task), promptBlock(task), subagentWork(task, items), transcriptButton(task, items, sessionId));
}
