// Unit tests for the live transcript modal: the pure rules (public/js/tasks/transcript-live-logic.js), the follow controller
// with fake timers (transcript-live.js), and the server's stamp cache (lib/transcripts/stamp-cache.js, subagent-transcript.js).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-live-'));
process.env.CLAUDE_GUI_DATA = path.join(root, 'data');
const { createStampCache } = require('../lib/transcripts/stamp-cache');
const { subagentTranscript } = require('../lib/transcripts/subagent-transcript');

const load = file => import(`../public/js/tasks/${file}`);

describe('planUpdate', () => {
  test('none, append, redraw', async () => {
    const { planUpdate } = await load('transcript-live-logic.js');
    assert.deepEqual(planUpdate(['a', 'b'], ['a', 'b']), { mode: 'none', from: 2 });
    assert.deepEqual(planUpdate(['a', 'b'], ['a', 'b', 'c']), { mode: 'append', from: 2 });
    assert.equal(planUpdate(['a', 'b'], ['a']).mode, 'redraw');
    assert.equal(planUpdate(['a', 'b'], ['a', 'x', 'c']).mode, 'redraw');
    assert.equal(planUpdate([], ['a']).mode, 'redraw');
    assert.equal(planUpdate([], []).mode, 'none');
  });
  test('itemSignatures differ when an item changes', async () => {
    const { itemSignatures } = await load('transcript-live-logic.js');
    assert.notDeepEqual(itemSignatures([{ kind: 'text', text: 'a' }]), itemSignatures([{ kind: 'text', text: 'b' }]));
  });
});

describe('makeThrottle', () => {
  test('first call runs now, calls inside the window give one trailing run', async () => {
    const { makeThrottle } = await load('transcript-live-logic.js');
    let t = 1000; let timer = null; let runs = 0;
    const timers = { now: () => t, set: (fn, ms) => { timer = { fn, at: t + ms }; return 1; }, clear: () => { timer = null; } };
    const throttle = makeThrottle(() => { runs++; }, 1000, timers);
    throttle.call(); assert.equal(runs, 1);
    t = 1200; throttle.call(); throttle.call(); assert.equal(runs, 1);
    assert.equal(timer.at, 2000);
    t = 2000; timer.fn(); assert.equal(runs, 2);
    t = 3500; throttle.call(); assert.equal(runs, 3);
  });
  test('cancel drops the trailing run', async () => {
    const { makeThrottle } = await load('transcript-live-logic.js');
    let t = 0; let timer = null; let runs = 0;
    const throttle = makeThrottle(() => { runs++; }, 1000, { now: () => t, set: fn => { timer = fn; return 1; }, clear: () => { timer = null; } });
    throttle.call(); t = 10; throttle.call(); throttle.cancel();
    assert.equal(timer, null); assert.equal(runs, 1);
  });
});

describe('makeLatest and isAtBottom', () => {
  test('only the newest token is latest', async () => {
    const { makeLatest } = await load('transcript-live-logic.js');
    const latest = makeLatest();
    const a = latest.next(); const b = latest.next();
    assert.equal(latest.isLatest(a), false); assert.equal(latest.isLatest(b), true);
  });
  test('isAtBottom uses a slack', async () => {
    const { isAtBottom } = await load('transcript-live-logic.js');
    assert.equal(isAtBottom({ scrollTop: 560, scrollHeight: 1000, clientHeight: 400 }), true);
    assert.equal(isAtBottom({ scrollTop: 100, scrollHeight: 1000, clientHeight: 400 }), false);
  });
});

describe('followTranscript', () => {
  function setup({ status = 'running', isOpen = () => true } = {}) {
    const task = { id: 't', status };
    const drawn = []; let listener = null; let reads = 0; let interval = null; let cleared = false;
    const timers = { now: () => 0, set: () => 1, clear() {}, setEvery: fn => { interval = fn; return 9; }, clearEvery: () => { cleared = true; } };
    return { task, drawn, timers, state: { get listener() { return listener; }, get reads() { return reads; }, get interval() { return interval; }, get cleared() { return cleared; } },
      make: async () => {
        const { followTranscript } = await load('transcript-live.js');
        return followTranscript({ read: async () => { reads++; return [reads]; }, getTask: () => task, draw: (tk, picked, running) => drawn.push({ picked, running }), isOpen,
          listen: fn => { listener = fn; return () => { listener = null; }; }, timers, safetyMs: 10 });
      } };
  }
  test('a running task is followed on events and the end is read once more, then everything stops', async () => {
    const s = setup();
    const live = await s.make();
    await live.start();
    assert.equal(s.drawn.length, 1); assert.equal(s.drawn[0].running, true);
    assert.ok(s.state.listener); assert.ok(s.state.interval);
    s.state.listener(); await new Promise(resolve => setImmediate(resolve)); // first call after the first read: throttle window (now() is 0) -> trailing timer, no read
    s.task.status = 'completed';
    s.state.listener(); await new Promise(resolve => setImmediate(resolve));
    assert.equal(s.drawn.at(-1).running, false);
    assert.equal(s.state.listener, null); assert.equal(s.state.cleared, true);
  });
  test('a finished task is read once with no listener or timer', async () => {
    const s = setup({ status: 'completed' });
    await (await s.make()).start();
    assert.equal(s.drawn.length, 1); assert.equal(s.state.listener, null); assert.equal(s.state.interval, null);
  });
  test('a response is dropped when the modal closed meanwhile', async () => {
    let open = true;
    const s = setup({ isOpen: () => open });
    const live = await s.make();
    const started = live.start(); open = false; await started;
    assert.equal(s.drawn.length, 0); assert.equal(s.state.listener, null);
  });
});

describe('stamp cache', () => {
  test('hit only with the same stamp; the oldest entry is dropped', () => {
    const cache = createStampCache(2);
    cache.set('a', '1', 'A'); cache.set('b', '1', 'B');
    assert.equal(cache.get('a', '1'), 'A'); assert.equal(cache.get('a', '2'), undefined);
    cache.set('c', '1', 'C');
    assert.equal(cache.get('a', '1'), undefined); assert.equal(cache.get('c', '1'), 'C');
  });
  test('subagentTranscript reuses the parse until the file grows', () => {
    const cwd = path.join(root, 'work');
    const cfg = { model: '', env: { CLAUDE_CONFIG_DIR: path.join(root, 'cfg') } };
    const dir = path.join(root, 'cfg', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
    const sub = path.join(dir, 'c1', 'subagents');
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(dir, 'c1.jsonl'), `${JSON.stringify({ type: 'user', uuid: 'u', message: { content: 'hi' } })}\n`);
    fs.writeFileSync(path.join(sub, 'agent-a.meta.json'), JSON.stringify({ toolUseId: 'toolu_x' }));
    const line = text => `${JSON.stringify({ type: 'assistant', isSidechain: true, message: { content: [{ type: 'text', text }] } })}\n`;
    fs.writeFileSync(path.join(sub, 'agent-a.jsonl'), line('one'));
    const session = { cwd, claudeSessionId: 'c1' };
    const first = subagentTranscript(cfg, session, 'toolu_x');
    assert.equal(subagentTranscript(cfg, session, 'toolu_x'), first); // same array: served from the cache
    fs.appendFileSync(path.join(sub, 'agent-a.jsonl'), line('two'));
    const grown = subagentTranscript(cfg, session, 'toolu_x');
    assert.notEqual(grown, first); assert.equal(grown.length, first.length + 1);
  });
});
