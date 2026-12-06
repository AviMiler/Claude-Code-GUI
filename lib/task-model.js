/**
 * A subagent's model, seen in its assistant events: stored on its task, then the model's context window is looked up
 * once (context-window.js, cached) so the task row can show a context bar. Each step broadcasts the task list.
 * The model comes only from the CLI's events, never from a request.
 */
const tasks = require('./task-tracker');
const { broadcast } = require('./event-hub');
const { loadConfig } = require('./config');
const { contextWindowFor } = require('./context/context-window');

const publish = (sessionId, list) => list && broadcast({ type: 'tasks', sessionId, tasks: list });

/**
 * @param {string} sessionId @param {{toolUseId:string, model:string}} subagent from task-events readSubagentModel
 * @returns {Promise<void>} resolves after the window was looked up; never rejects (a failed lookup is logged)
 */
async function noteTaskModel(sessionId, { toolUseId, model }) {
  const first = tasks.setModel(sessionId, toolUseId, model);
  if (!first) return; // unknown task or the same model again: one lookup and one rebroadcast per task
  publish(sessionId, first);
  try {
    publish(sessionId, tasks.setWindow(sessionId, toolUseId, await contextWindowFor(loadConfig(), { model }, model)));
  } catch (error) {
    console.error('[task-model] context window of a subagent not found:', error);
  }
}

module.exports = { noteTaskModel };
