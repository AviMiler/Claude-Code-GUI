/**
 * Background tasks and subagents as the CLI reports them (`system/task_*` events, and the subagent's own assistant events).
 * Part of the CLI event format, so it is kept next to event-translator.js (which re-exports readTaskEvent).
 */

const TASK_END_STATUSES = new Set(['completed', 'failed', 'stopped', 'killed']);
/** The whole task list is rebroadcast on every progress event, so the subagent's prompt is cut here, on the server. */
const MAX_PROMPT_CHARS = 2000;

const capPrompt = prompt => (typeof prompt !== 'string' ? undefined
  : prompt.length > MAX_PROMPT_CHARS ? `${prompt.slice(0, MAX_PROMPT_CHARS)}…` : prompt);

/**
 * Background task (shell command, subagent, Monitor) from `system/task_started|task_progress|task_notification`.
 * @param {object} event parsed CLI event
 * @returns {{id:string, phase:'started'|'progress'|'ended', fields:object}|null} fields: only what this event knows
 */
function readTaskEvent(event) {
  if (event.type !== 'system' || !event.task_id) return null;
  const usage = event.usage ? { tokens: event.usage.total_tokens ?? null, toolUses: event.usage.tool_uses ?? null,
    durationMs: event.usage.duration_ms ?? null } : undefined;
  const common = { toolUseId: event.tool_use_id, description: event.description, summary: event.summary, usage };
  if (event.subtype === 'task_started') {
    return { id: event.task_id, phase: 'started', fields: { ...common, status: 'running', type: event.task_type,
      agent: event.subagent_type, background: event.is_backgrounded, spawnDepth: event.spawn_depth, prompt: capPrompt(event.prompt) } };
  }
  if (event.subtype === 'task_progress') return { id: event.task_id, phase: 'progress', fields: { ...common, lastTool: event.last_tool_name } };
  if (event.subtype === 'task_notification') {
    const status = TASK_END_STATUSES.has(event.status) ? event.status : 'completed';
    return { id: event.task_id, phase: 'ended', fields: { ...common, status, outputFile: event.output_file || undefined } };
  }
  return null;
}

/**
 * The model a subagent runs on: task events do not carry it, but the subagent's assistant events do
 * (parent_tool_use_id is the tool call that started the task).
 * @param {object} event parsed CLI event
 * @returns {{toolUseId:string, model:string}|null}
 */
function readSubagentModel(event) {
  const model = event.message?.model;
  if (event.type !== 'assistant' || !event.parent_tool_use_id || typeof model !== 'string' || !model) return null;
  return { toolUseId: event.parent_tool_use_id, model };
}

module.exports = { readTaskEvent, readSubagentModel, MAX_PROMPT_CHARS };
