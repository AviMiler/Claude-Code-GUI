// Feature A: CLI hook runs and forwarded subagent text (lib/hook-events.js, lib/cli-flags/stream-flags.js,
// lib/event-translator.js, public/js/hooks/hook-state.js, dev/fake-hooks.js on the fake CLI).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('child_process');
const { streamFlagArgs } = require('../lib/cli-flags/stream-flags');
const { readHookItem, noteHookStart, withHookDuration, isHiddenHook, MAX_OUTPUT_CHARS } = require('../lib/hook-events');
const { translateEvent } = require('../lib/event-translator');

const response = (extra = {}) => ({ type: 'system', subtype: 'hook_response', hook_id: 'h1', hook_name: 'PreToolUse:Read', hook_event: 'PreToolUse',
  output: 'pre-read\n', stdout: 'pre-read\n', stderr: '', exit_code: 0, outcome: 'success', ...extra });

describe('stream flags', () => {
  test('each flag only when the CLI lists it', () => {
    assert.deepEqual(streamFlagArgs(flag => flag === '--forward-subagent-text'), ['--forward-subagent-text']);
    assert.deepEqual(streamFlagArgs(flag => flag === '--include-hook-events'), ['--include-hook-events']);
    assert.deepEqual(streamFlagArgs(() => false), []);
  });
});

describe('hook events', () => {
  test('hook_response becomes a hook item; hook_started and hook_progress show nothing', () => {
    assert.deepEqual(translateEvent(response()), [{ kind: 'hook', hookId: 'h1', name: 'PreToolUse:Read', event: 'PreToolUse', outcome: 'success', exitCode: 0, output: 'pre-read' }]);
    assert.deepEqual(translateEvent({ type: 'system', subtype: 'hook_started', hook_id: 'h1', hook_name: 'X', hook_event: 'Stop' }), []);
    assert.deepEqual(translateEvent({ type: 'system', subtype: 'hook_progress', hook_id: 'h1' }), []);
  });

  test('a failed hook keeps its stderr and exit code; long output is cut', () => {
    const [failed] = translateEvent(response({ output: '', stdout: '', stderr: 'boom\n', exit_code: 1, outcome: 'error' }));
    assert.equal(failed.output, 'boom');
    assert.equal(failed.exitCode, 1);
    assert.equal(failed.outcome, 'error');
    const [long] = translateEvent(response({ output: 'x'.repeat(MAX_OUTPUT_CHARS + 50) }));
    assert.ok(long.output.endsWith('… (קוצר)') && long.output.length < MAX_OUTPUT_CHARS + 20);
  });

  test('missing fields do not throw', () => {
    const item = readHookItem({ type: 'system', subtype: 'hook_response' });
    assert.equal(item.kind, 'hook');
    assert.equal(item.output, '');
    assert.equal(readHookItem({ type: 'assistant' }), null);
  });

  test('duration is timed from hook_started, once', () => {
    const item = readHookItem(response({ hook_id: 'timed' }));
    assert.equal(withHookDuration(item).durationMs, undefined); // no start seen
    noteHookStart({ type: 'system', subtype: 'hook_started', hook_id: 'timed' });
    const timed = withHookDuration(item);
    assert.ok(timed.durationMs >= 0 && timed.durationMs < 1000);
    assert.equal(withHookDuration(item).durationMs, undefined); // the start was consumed
    assert.equal(withHookDuration({ kind: 'text', text: 'x' }).durationMs, undefined);
  });

  test('hidden: a silent Stop hook and the verify hook\'s own block; everything else shows', () => {
    const stop = extra => ({ kind: 'hook', event: 'Stop', outcome: 'success', exitCode: 0, output: '', ...extra });
    assert.equal(isHiddenHook(stop(), 0), true);
    assert.equal(isHiddenHook(stop({ output: 'wrote notes' }), 0), false);
    assert.equal(isHiddenHook(stop({ outcome: 'blocking', exitCode: 2, output: 'check failed' }), 1), true);
    assert.equal(isHiddenHook(stop({ outcome: 'blocking', exitCode: 2, output: 'user hook says no' }), 0), false);
    assert.equal(isHiddenHook({ kind: 'hook', event: 'PreToolUse', outcome: 'success', exitCode: 0, output: '' }, 0), false);
    assert.equal(isHiddenHook({ kind: 'text', text: '' }, 1), false);
  });
});

describe('hook events: edges and wiring', () => {
  test('duration is exact with a stubbed clock; a start without id or beyond the cap is bounded', () => {
    const real = Date.now;
    try {
      Date.now = () => 1000;
      noteHookStart({ type: 'system', subtype: 'hook_started', hook_id: 'clock' });
      noteHookStart({ type: 'system', subtype: 'hook_started' }); // no id: ignored
      Date.now = () => 1250;
      assert.equal(withHookDuration(readHookItem(response({ hook_id: 'clock' }))).durationMs, 250);
      for (let i = 0; i < 300; i += 1) noteHookStart({ type: 'system', subtype: 'hook_started', hook_id: `many-${i}` });
      assert.equal(withHookDuration(readHookItem(response({ hook_id: 'many-0' }))).durationMs, undefined); // evicted
      assert.equal(withHookDuration(readHookItem(response({ hook_id: 'many-299' }))).durationMs, 0);
    } finally { Date.now = real; }
  });

  test('outcome falls back to the exit code; stdout and stderr join when output is empty', () => {
    assert.equal(readHookItem(response({ outcome: undefined, exit_code: 1 })).outcome, 'error');
    assert.equal(readHookItem(response({ outcome: undefined, exit_code: 0 })).outcome, 'success');
    assert.equal(readHookItem(response({ output: '', stdout: 'a', stderr: 'b' })).output, 'a\nb');
  });

  test('isHiddenHook boundaries', () => {
    const stop = extra => ({ kind: 'hook', event: 'Stop', outcome: 'success', exitCode: 0, output: '', ...extra });
    assert.equal(isHiddenHook(stop({ outcome: 'blocking', exitCode: 2 }), 0), false); // not the verify hook's block
    assert.equal(isHiddenHook(stop({ outcome: 'error', exitCode: 1 }), 0), false);
    assert.equal(isHiddenHook(stop({ outcome: 'cancelled', exitCode: null }), 0), false);
  });

  test('the runtime times a hook between hook_started and hook_response', () => {
    const { createRuntimeEvents } = require('../lib/runtime-events');
    const seen = [];
    const hooks = new Proxy({ onItem: (id, item) => seen.push(item) }, { get: (target, name) => target[name] || (() => {}) });
    const events = createRuntimeEvents({ hooks: () => hooks, runtimes: new Map(), scheduleIdle() {}, permissions: {}, spare: {} });
    const runtime = { sessionId: 's1', turnActive: true, runningTasks: new Set(), pending: new Map() };
    events.handleMessage(runtime, { type: 'system', subtype: 'hook_started', hook_id: 'rt1', hook_name: 'Stop', hook_event: 'Stop' });
    events.handleMessage(runtime, response({ hook_id: 'rt1', hook_name: 'Stop', hook_event: 'Stop', output: 'x' }));
    const hook = seen.find(item => item.kind === 'hook');
    assert.ok(hook && hook.durationMs >= 0, 'the hook item carries its duration');
  });
});

describe('hook row labels', () => {
  test('state and duration text', async () => {
    const { hookState, formatDuration } = await import('../public/js/hooks/hook-state.js');
    assert.deepEqual(hookState({ outcome: 'success', exitCode: 0 }), { label: 'הצליח', state: 'ok' });
    assert.deepEqual(hookState({ outcome: 'blocking', exitCode: 2 }), { label: 'חסם', state: 'blocked' });
    assert.equal(hookState({ outcome: 'error', exitCode: 1 }).state, 'failed');
    assert.equal(hookState({ outcome: 'cancelled', exitCode: null }).label, 'בוטל');
    assert.equal(formatDuration(120), '120 מ״ש');
    assert.equal(formatDuration(2500), '2.5 שנ׳');
  });
});

/** Runs one prompt through the fake CLI and returns its stream-json events. */
function runFake(args, prompt) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, CLAUDE_CONFIG_DIR: require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'cg-hook-')) };
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'dev', 'fake-claude.js'), ...args], { env, stdio: ['pipe', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', chunk => { text += chunk; });
    child.on('error', reject);
    child.on('close', () => resolve(text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))));
    child.stdin.end(`${JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } })}\n`);
  });
}

describe('fake CLI (dev/fake-hooks.js)', () => {
  test('hooks keyword with the flag: hook items; without the flag: none', async () => {
    const withFlag = (await runFake(['--include-hook-events'], 'run hooks')).flatMap(translateEvent).filter(item => item.kind === 'hook');
    assert.deepEqual(withFlag.map(item => [item.name, item.outcome]), [['PreToolUse:Bash', 'success'], ['PostToolUse:Edit', 'error'], ['Stop', 'success'], ['Stop', 'success']]);
    assert.equal(withFlag[1].output, 'prettier: file not formatted');
    assert.equal((await runFake([], 'run hooks')).filter(event => /^hook_/.test(event.subtype || '')).length, 0);
  });

  test('subtext keyword: the subagent\'s text and thinking arrive nested under the Agent call only with the flag', async () => {
    const nested = events => events.flatMap(translateEvent).filter(item => item.parent);
    const on = nested(await runFake(['--forward-subagent-text'], 'subtext'));
    assert.deepEqual(on.map(item => item.kind), ['tool', 'tool-result', 'thinking', 'text']);
    const agent = (await runFake(['--forward-subagent-text'], 'subtext')).flatMap(translateEvent).find(item => item.kind === 'tool' && item.name === 'Agent');
    assert.ok(on.every(item => item.parent === agent.id));
    assert.deepEqual(nested(await runFake([], 'subtext')).map(item => item.kind), ['tool', 'tool-result']);
  });
});
