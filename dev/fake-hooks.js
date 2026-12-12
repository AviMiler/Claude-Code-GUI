/**
 * Hook lifecycle events and forwarded subagent text for the fake CLI (fake-claude.js), shaped like the real CLI 2.1.314
 * (checked with a Haiku run): system/hook_started + hook_response (hook_id, hook_name "Event:matcher", hook_event, output,
 * stdout, stderr, exit_code, outcome), and, with --forward-subagent-text, the subagent's text / thinking as assistant events
 * with parent_tool_use_id. Prompt keywords: "hooks" -> a PreToolUse hook with output, a failing PostToolUse hook, a silent
 * Stop hook and a Stop hook with output (needs --include-hook-events); "subtext" -> a subagent that reads a file and answers
 * (its tool calls always show, its text only with --forward-subagent-text).
 */
let counter = 0;

function hookRun(out, sessionId, { name, event, output = '', stderr = '', exitCode = 0, outcome = 'success' }, sleep) {
  const hookId = `hook-${++counter}`;
  out({ type: 'system', subtype: 'hook_started', hook_id: hookId, hook_name: name, hook_event: event, session_id: sessionId });
  return sleep(40).then(() => out({ type: 'system', subtype: 'hook_response', hook_id: hookId, hook_name: name, hook_event: event,
    output: output || stderr, stdout: output, stderr, exit_code: exitCode, outcome, session_id: sessionId }));
}

async function subagent(out, sessionId, args, sleep) {
  const id = `toolu_sub_${++counter}`;
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Agent', input: { description: 'Read a.txt', subagent_type: 'general-purpose', prompt: 'Read a.txt and report' } }] }, parent_tool_use_id: null, session_id: sessionId });
  const child = `toolu_child_${++counter}`;
  const inner = content => out({ type: 'assistant', message: { content }, parent_tool_use_id: id, session_id: sessionId });
  inner([{ type: 'tool_use', id: child, name: 'Read', input: { file_path: 'a.txt' } }]);
  out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: child, content: '1\thello' }] }, parent_tool_use_id: id, session_id: sessionId });
  await sleep(20);
  if (args.includes('--forward-subagent-text')) {
    inner([{ type: 'thinking', thinking: 'The file holds one word; I will report it.' }]);
    inner([{ type: 'text', text: 'הקובץ a.txt מכיל את המילה **hello**.' }]);
  }
  out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'The file contains hello.' }] }, parent_tool_use_id: null, session_id: sessionId });
}

/** @param {string} prompt @param {Function} out @param {string} sessionId @param {string[]} args the CLI's own arguments */
async function run(prompt, out, sessionId, args, sleep) {
  if (/subtext/.test(prompt)) await subagent(out, sessionId, args, sleep);
  if (!/\bhooks\b/.test(prompt) || !args.includes('--include-hook-events')) return;
  await hookRun(out, sessionId, { name: 'PreToolUse:Bash', event: 'PreToolUse', output: 'checked: npm test is allowed' }, sleep);
  await hookRun(out, sessionId, { name: 'PostToolUse:Edit', event: 'PostToolUse', stderr: 'prettier: file not formatted', exitCode: 1, outcome: 'error' }, sleep);
  await hookRun(out, sessionId, { name: 'Stop', event: 'Stop' }, sleep);
  await hookRun(out, sessionId, { name: 'Stop', event: 'Stop', output: 'summary written to notes.md' }, sleep);
}

module.exports = { run };
