// Unit tests for lib/task-events.js and lib/task-tracker.js setModel / setWindow (pure, in memory).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { readTaskEvent, readSubagentModel, MAX_PROMPT_CHARS } = require('../lib/task-events');
const translator = require('../lib/event-translator');
const tracker = require('../lib/task-tracker');

const started = extra => ({ type: 'system', subtype: 'task_started', task_id: 't1', tool_use_id: 'tu1', task_type: 'local_agent', ...extra });

describe('readTaskEvent: subagent fields', () => {
  test('event-translator still exports the same function', () => assert.equal(translator.readTaskEvent, readTaskEvent));

  test('task_started carries spawnDepth and the prompt', () => {
    const { fields } = readTaskEvent(started({ spawn_depth: 2, prompt: 'look around' }));
    assert.equal(fields.spawnDepth, 2);
    assert.equal(fields.prompt, 'look around');
  });

  test('a long prompt is cut on the server with an ellipsis', () => {
    const { fields } = readTaskEvent(started({ prompt: 'x'.repeat(MAX_PROMPT_CHARS + 500) }));
    assert.equal(fields.prompt.length, MAX_PROMPT_CHARS + 1);
    assert.ok(fields.prompt.endsWith('…'));
  });

  test('no prompt: the field stays undefined; progress events do not carry it', () => {
    assert.equal(readTaskEvent(started({})).fields.prompt, undefined);
    const progress = readTaskEvent({ type: 'system', subtype: 'task_progress', task_id: 't1', prompt: 'p', spawn_depth: 3 });
    assert.equal(progress.fields.prompt, undefined);
    assert.equal(progress.fields.spawnDepth, undefined);
  });
});

describe('readSubagentModel', () => {
  test('reads the model of an assistant event that belongs to a tool call', () => {
    const event = { type: 'assistant', parent_tool_use_id: 'tu1', message: { model: 'claude-haiku-5-5', content: [] } };
    assert.deepEqual(readSubagentModel(event), { toolUseId: 'tu1', model: 'claude-haiku-5-5' });
  });

  test('null for the top-level conversation, a missing model and other event types', () => {
    assert.equal(readSubagentModel({ type: 'assistant', message: { model: 'm' } }), null);
    assert.equal(readSubagentModel({ type: 'assistant', parent_tool_use_id: 'tu1', message: {} }), null);
    assert.equal(readSubagentModel({ type: 'user', parent_tool_use_id: 'tu1', message: { model: 'm' } }), null);
  });
});

describe('task-tracker setModel and setWindow', () => {
  const session = 'task-events-test';
  const begin = () => { tracker.forget(session); tracker.apply(session, readTaskEvent(started({}))); };

  test('unknown tool call: null', () => {
    begin();
    assert.equal(tracker.setModel(session, 'other', 'm1'), null);
    assert.equal(tracker.setModel('no-such-session', 'tu1', 'm1'), null);
  });

  test('a new model is set once; the same model again changes nothing', () => {
    begin();
    const list = tracker.setModel(session, 'tu1', 'm1');
    assert.equal(list[0].model, 'm1');
    assert.equal(tracker.setModel(session, 'tu1', 'm1'), null);
    assert.equal(tracker.setModel(session, 'tu1', 'm2')[0].model, 'm2');
  });

  test('the model survives progress events', () => {
    begin();
    tracker.setModel(session, 'tu1', 'm1');
    const list = tracker.apply(session, readTaskEvent({ type: 'system', subtype: 'task_progress', task_id: 't1', usage: { total_tokens: 5 } }));
    assert.equal(list[0].model, 'm1');
  });

  test('setWindow stamps window, source, estimate and warn percent; null window changes nothing', () => {
    begin();
    assert.equal(tracker.setWindow(session, 'tu1', { window: null, source: null, estimate: false, warnPercent: 70 }), null);
    const [task] = tracker.setWindow(session, 'tu1', { window: 32768, source: 'model', estimate: true, warnPercent: 80 });
    assert.deepEqual([task.window, task.windowSource, task.windowEstimate, task.warnPercent], [32768, 'model', true, 80]);
    assert.equal(tracker.setWindow(session, 'nope', { window: 1, source: 'config', estimate: false, warnPercent: 70 }), null);
  });
});
