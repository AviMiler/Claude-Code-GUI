/** One subagent's whole conversation as GUI items, read from the CLI's subagent file (<id>/subagents/agent-<id>.jsonl): its prompt, text, thinking, tool calls with their results, and the agents it started. */
const { readSubagents } = require('./transcript-files');
const { rawText, subagentItems } = require('./transcript-items');

/** The first message of the agent: what the main agent asked it (a user line, not meta). @returns {object|null} a `user` item */
function promptItem(lines, toolUseId) {
  const first = lines.find(line => line.type === 'user' && !line.isMeta);
  const text = first ? rawText(first) : '';
  return text.trim() ? { kind: 'user', text, parent: toolUseId } : null;
}

/** The agent's items; after each tool call that started an agent, that agent's items too (the same order the live rows nest). */
function agentItems(agents, toolUseId, done) {
  done.add(toolUseId);
  const lines = agents.get(toolUseId);
  const own = [promptItem(lines, toolUseId), ...subagentItems(lines, toolUseId)].filter(Boolean);
  return own.flatMap(item => (item.kind === 'tool' && agents.has(item.id) && !done.has(item.id) ? [item, ...agentItems(agents, item.id, done)] : [item]));
}

/**
 * @param {object} config
 * @param {{cwd:string, claudeSessionId?:string, conversations?:string[]}} session
 * @param {string} toolUseId the tool call that started the subagent
 * @returns {object[]|null} the items in order (the agent's items have `parent` set), null when the CLI has no file for it
 */
function subagentTranscript(config, session, toolUseId) {
  const ids = [session.claudeSessionId, ...(session.conversations || [])].filter(Boolean);
  for (const id of ids) {
    const agents = readSubagents(config, { cwd: session.cwd, id });
    if (agents.has(toolUseId)) return agentItems(agents, toolUseId, new Set());
  }
  return null;
}

module.exports = { subagentTranscript };
