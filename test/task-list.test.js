// Unit tests for the background tasks list helpers: order, kind filter, subagent activity (public/js/tasks/, pure modules).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const list = () => import('../public/js/tasks/task-list.js');
const activity = () => import('../public/js/tasks/subagent-activity.js');
const task = (id, status, startedAt, type) => ({ id, status, startedAt, type });

describe('orderTasks', () => {
  test('running first, then finished; newest first inside each group', async () => {
    const { orderTasks } = await list();
    const tasks = [task('a', 'completed', 5), task('b', 'running', 1), task('c', 'failed', 9), task('d', 'running', 3), task('e', 'killed', 2)];
    assert.deepEqual(orderTasks(tasks).map(item => item.id), ['d', 'b', 'c', 'a', 'e']);
  });
  test('does not change the input array', async () => {
    const { orderTasks } = await list();
    const tasks = [task('a', 'completed', 1), task('b', 'running', 0)];
    orderTasks(tasks);
    assert.equal(tasks[0].id, 'a');
  });
});

describe('kinds', () => {
  const tasks = [task('1', 'running', 1, 'local_agent'), task('2', 'running', 2, 'remote_agent'), task('3', 'completed', 3, 'local_bash'),
    task('4', 'completed', 4, 'monitor'), task('5', 'completed', 5, 'local_workflow'), task('6', 'completed', 6, undefined)];
  test('kindOf groups the types', async () => {
    const { kindOf } = await list();
    assert.deepEqual(tasks.map(kindOf), ['agent', 'agent', 'command', 'other', 'other', 'other']);
  });
  test('filterTasks keeps one kind; all and an unknown kind keep everything', async () => {
    const { filterTasks } = await list();
    assert.deepEqual(filterTasks(tasks, 'agent').map(item => item.id), ['1', '2']);
    assert.deepEqual(filterTasks(tasks, 'command').map(item => item.id), ['3']);
    assert.equal(filterTasks(tasks, 'other').length, 3);
    assert.equal(filterTasks(tasks, 'all').length, 6);
    assert.equal(filterTasks(tasks, 'nope').length, 6);
  });
  test('kindCounts adds up to the total', async () => {
    const { kindCounts } = await list();
    assert.deepEqual(kindCounts(tasks), { all: 6, agent: 2, command: 1, other: 3 });
  });
});

describe('running-now filter', () => {
  const tasks = [task('1', 'running', 1, 'local_agent'), task('2', 'completed', 2, 'local_agent'), task('3', 'running', 3, 'local_bash'), task('4', 'failed', 4, 'local_bash')];
  test('runningOnly keeps only running tasks and combines with the kind (AND)', async () => {
    const { filterTasks } = await list();
    assert.deepEqual(filterTasks(tasks, 'all', true).map(item => item.id), ['1', '3']);
    assert.deepEqual(filterTasks(tasks, 'agent', true).map(item => item.id), ['1']);
    assert.deepEqual(filterTasks(tasks, 'other', true), []);
    assert.equal(filterTasks(tasks, 'all').length, 4);
  });
  test('kindCounts counts only the running ones when asked', async () => {
    const { kindCounts } = await list();
    assert.deepEqual(kindCounts(tasks, true), { all: 2, agent: 1, command: 1, other: 0 });
    assert.deepEqual(kindCounts(tasks), { all: 4, agent: 2, command: 2, other: 0 });
  });
});

describe('capRunning', () => {
  const many = Array.from({ length: 8 }, (_, index) => task(String(index), 'running', index));
  test('the first 5 and how many are hidden; showAll gives every task', async () => {
    const { capRunning } = await list();
    assert.deepEqual([capRunning(many, false).shown.length, capRunning(many, false).hidden], [5, 3]);
    assert.deepEqual([capRunning(many, true).shown.length, capRunning(many, true).hidden], [8, 0]);
    assert.equal(capRunning(many.slice(0, 3), false).hidden, 0);
  });
});

describe('collectActivity', () => {
  const items = [
    { kind: 'text', text: 'main', parent: null },
    { kind: 'tool', id: 'x1', name: 'Read', input: { file_path: 'a.js' }, parent: 'T' },
    { kind: 'tool-result', toolUseId: 'x1', parent: 'T', isError: false },
    { kind: 'tool', id: 'x2', name: 'Bash', input: { command: 'ls' }, parent: 'T' },
    { kind: 'tool-result', toolUseId: 'x2', parent: 'T', isError: true },
    { kind: 'tool', id: 'x3', name: 'Grep', input: {}, parent: 'T' },
    { kind: 'text', text: 'found it', parent: 'T' },
    { kind: 'tool', id: 'y1', name: 'Read', input: {}, parent: 'OTHER' },
  ];
  test('counts, states and the latest text of one subagent only', async () => {
    const { collectActivity } = await activity();
    const found = collectActivity(items, 'T');
    assert.equal(found.total, 3);
    assert.equal(found.failed, 1);
    assert.deepEqual(found.recent.map(tool => tool.state), ['done', 'error', 'running']);
    assert.equal(found.lastText, 'found it');
  });
  test('limit keeps the latest tool calls', async () => {
    const { collectActivity } = await activity();
    assert.deepEqual(collectActivity(items, 'T', 2).recent.map(tool => tool.name), ['Bash', 'Grep']);
  });
  test('null without a tool call id, without items or without anything of it', async () => {
    const { collectActivity } = await activity();
    assert.equal(collectActivity(items, undefined), null);
    assert.equal(collectActivity([], 'T'), null);
    assert.equal(collectActivity(items, 'NONE'), null);
  });
  test('a long text is cut', async () => {
    const { collectActivity } = await activity();
    const found = collectActivity([{ kind: 'text', text: 'x'.repeat(900), parent: 'T' }], 'T');
    assert.equal(found.lastText.length, 601);
  });
});

test('taskBadges: status, kind and agent type, the same set for the open header and the collapsed row', async () => {
  const { taskBadges } = await import('../public/js/tasks/task-format.js');
  assert.deepEqual(taskBadges({ status: 'running', type: 'local_agent', agent: 'general-purpose' }),
    [{ text: 'רץ', tone: 'info' }, { text: 'סוכן משנה', tone: '' }, { text: 'general-purpose', tone: '' }]);
  assert.deepEqual(taskBadges({ status: 'completed', type: 'local_bash' }), [{ text: 'הסתיים', tone: 'success' }, { text: 'פקודה', tone: '' }]);
});

test('transcriptItems: the agent\'s own items plus those of agents it started, in order; nothing for an unknown id', async () => {
  const { transcriptItems, transcriptCounts } = await import('../public/js/tasks/subagent-transcript.js');
  const items = [{ kind: 'user', text: 'hi' }, { kind: 'tool', id: 'A', name: 'Agent' }, { kind: 'text', text: 'one', parent: 'A' },
    { kind: 'tool', id: 'B', name: 'Agent', parent: 'A' }, { kind: 'tool', id: 'C', name: 'Bash', parent: 'B' },
    { kind: 'tool-result', toolUseId: 'C', parent: 'B', isError: true }, { kind: 'tool', id: 'D', name: 'Bash', parent: 'Z' }, { kind: 'text', text: 'main' }];
  assert.deepEqual(transcriptItems(items, 'A').map(item => item.id || item.kind), ['text', 'B', 'C', 'tool-result']);
  assert.deepEqual(transcriptItems(items, 'B').map(item => item.id || item.kind), ['C', 'tool-result']);
  assert.deepEqual(transcriptItems(items, 'nope'), []);
  assert.deepEqual(transcriptItems([], 'A'), []);
  assert.deepEqual(transcriptCounts(transcriptItems(items, 'A')), { tools: 2, texts: 1, failed: 1 });
});

test('liveTranscript: the task prompt goes first as a user message; nothing when the browser holds no items', async () => {
  const { liveTranscript } = await import('../public/js/tasks/subagent-transcript.js');
  const items = [{ kind: 'tool', id: 'A', name: 'Agent' }, { kind: 'text', text: 'one', parent: 'A' }];
  // a warning notice always comes first: the fallback is partial (no text/thinking without --forward-subagent-text) and must say so
  assert.deepEqual(liveTranscript(items, { toolUseId: 'A', prompt: 'do it' }).map(item => item.kind), ['notice', 'user', 'text']);
  assert.deepEqual(liveTranscript(items, { toolUseId: 'A' }).map(item => item.kind), ['notice', 'text']);
  assert.deepEqual(liveTranscript([], { toolUseId: 'A', prompt: 'do it' }).map(item => item.kind), ['notice']);
  const [failed] = liveTranscript([], { toolUseId: 'A' }, 'failed');
  assert.notEqual(failed.text, liveTranscript([], { toolUseId: 'A' })[0].text); // a server that is too old says restart
});
