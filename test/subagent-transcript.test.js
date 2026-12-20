// Unit tests for lib/transcripts/subagent-transcript.js: a subagent's whole conversation from the CLI's subagent files
// (<id>/subagents/agent-<id>.jsonl + .meta.json), read from a fixture in a temp folder.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-sub-'));
process.env.CLAUDE_GUI_DATA = path.join(root, 'data');
const { subagentTranscript } = require('../lib/transcripts/subagent-transcript');

const CWD = path.join(root, 'work');
const CONFIG = { model: '', env: { CLAUDE_CONFIG_DIR: path.join(root, 'cfg') } };
const DIR = path.join(root, 'cfg', 'projects', CWD.replace(/[^a-zA-Z0-9]/g, '-'));
const SESSION = { cwd: CWD, claudeSessionId: 'conv-1' };
const jsonl = lines => `${lines.map(line => JSON.stringify(line)).join('\n')}\n`;
const assistant = content => ({ type: 'assistant', isSidechain: true, message: { content } });
const toolResult = (id, text, isError = false) => ({ type: 'user', isSidechain: true, message: { content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error: isError }] } });

function writeAgent(name, toolUseId, lines) {
  const dir = path.join(DIR, 'conv-1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.meta.json`), JSON.stringify({ toolUseId }));
  fs.writeFileSync(path.join(dir, `${name}.jsonl`), jsonl(lines));
}

before(() => {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, 'conv-1.jsonl'), jsonl([{ type: 'user', uuid: 'u1', message: { content: 'hi' } }]));
  writeAgent('agent-a', 'toolu_outer', [
    { type: 'user', isSidechain: true, message: { content: 'Find the bug' } },
    assistant([{ type: 'thinking', thinking: 'plan it' }, { type: 'text', text: 'Looking **now**' }, { type: 'tool_use', id: 'toolu_read', name: 'Read', input: { file_path: 'a.js' } }]),
    toolResult('toolu_read', 'file body'),
    assistant([{ type: 'tool_use', id: 'toolu_inner', name: 'Agent', input: { prompt: 'sub' } }]),
    toolResult('toolu_inner', 'inner done', true),
    assistant([{ type: 'text', text: 'Done' }]),
  ]);
  writeAgent('agent-b', 'toolu_inner', [{ type: 'user', isSidechain: true, message: { content: [{ type: 'text', text: 'Inner prompt' }] } }, assistant([{ type: 'text', text: 'inner text' }])]);
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

describe('subagentTranscript', () => {
  test('prompt, thinking, text, tool calls and results come out in order, nested agents inside their tool call', () => {
    const items = subagentTranscript(CONFIG, SESSION, 'toolu_outer');
    assert.deepEqual(items.map(item => `${item.kind}:${item.text ?? item.id ?? item.toolUseId}`.slice(0, 40)), [
      'user:Find the bug', 'thinking:plan it', 'text:Looking **now**', 'tool:toolu_read', 'tool-result:file body',
      'tool:toolu_inner', 'user:Inner prompt', 'text:inner text', 'tool-result:inner done', 'text:Done']);
    assert.equal(items.find(item => item.id === 'toolu_inner').parent, 'toolu_outer');
    assert.equal(items.find(item => item.text === 'inner text').parent, 'toolu_inner');
    assert.equal(items.find(item => item.toolUseId === 'toolu_inner').isError, true);
    assert.deepEqual(items.find(item => item.id === 'toolu_read').input, { file_path: 'a.js' });
  });

  test('an unknown tool call or a session without a file gives null', () => {
    assert.equal(subagentTranscript(CONFIG, SESSION, 'toolu_none'), null);
    assert.equal(subagentTranscript(CONFIG, { cwd: CWD, claudeSessionId: 'nope' }, 'toolu_outer'), null);
  });

  // Line shapes copied from a real CLI 2.1.3xx subagent file (content replaced): the prompt is a plain-string user line, the
  // CLI writes its own bookkeeping lines between (attachment, api-request*, data-flow-records), and its thinking blocks are
  // empty ("thinkingDisplay": "updates", only a signature): they are not shown, the prompt and the text are.
  test('the real file shape: prompt, text and tool calls show; bookkeeping lines and empty thinking do not', () => {
    const real = { isSidechain: true, agentId: 'a1', userType: 'external' };
    writeAgent('agent-real', 'toolu_real', [
      { ...real, type: 'user', message: { role: 'user', content: 'Task prompt' } },
      { ...real, type: 'attachment', attachment: { type: 'skill_listing', content: 'x' } },
      { type: 'data-flow-records', records: [] },
      { type: 'api-request-shape', shape: {} },
      { type: 'api-request-blob', message: { role: 'user', content: [{ type: 'text', text: 'blob' }] } },
      { type: 'api-request', requestId: 'r1' },
      { ...real, type: 'user', isMeta: true, message: { role: 'user', content: [{ type: 'text', text: 'meta text' }] } },
      { ...real, type: 'assistant', thinkingDisplay: 'updates', message: { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'sig' }] } },
      { ...real, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Answer text' }] } },
      { ...real, type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_r1', name: 'Read', input: {} }] } },
      { ...real, type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_r1', content: 'ok' }] } },
    ]);
    assert.deepEqual(subagentTranscript(CONFIG, SESSION, 'toolu_real').map(item => item.kind), ['user', 'text', 'tool', 'tool-result']);
  });

  test('an earlier conversation of the session (after /clear) is searched too', () => {
    assert.ok(subagentTranscript(CONFIG, { cwd: CWD, claudeSessionId: 'new', conversations: ['conv-1'] }, 'toolu_outer'));
  });
});

describe('GET /api/sessions/:id/subagent-transcript (the route handler)', () => {
  const store = require('../lib/session-store');
  const { TOOL_ROUTES } = require('../lib/api-routes-tools');
  const entry = TOOL_ROUTES.find(candidate => candidate.pattern.source.includes('subagent-transcript'));
  const ask = (session, toolUseId) => entry.handler({ config: CONFIG, params: [session.id], query: { toolUseId } });

  test('a real-looking tool call id is accepted and returns the items; ids with "/", ".." or spaces are 400', async () => {
    const session = store.create({ name: 's', cwd: CWD, mode: 'default' });
    store.update(session.id, { claudeSessionId: 'conv-1' });
    const live = store.get(session.id);
    writeAgent('agent-c', 'toolu_01Ab-c', [{ type: 'user', isSidechain: true, message: { content: 'P' } }, assistant([{ type: 'text', text: 'T' }])]);
    assert.deepEqual((await ask(live, 'toolu_01Ab-c')).items.map(item => item.kind), ['user', 'text']);
    assert.deepEqual(await ask(live, 'toolu_missing'), { items: [] });
    for (const bad of ['../x', 'a/b', 'a b', '', undefined]) await assert.rejects(async () => ask(live, bad), { status: 400 }, String(bad));
  });
});
