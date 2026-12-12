// Tests for the backstop in lib/session-events.js onModeChange: a permission mode the CLI reports that the session's limits (safe mode,
// restricted) refuse is not stored; the CLI is sent back to "default" once (no loop), and a fork's mode that the limits refuse is said in `notice`.
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-mp-'));
const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-mp-proj-'));
process.env.CLAUDE_GUI_DATA = dataDir;
process.env.CLAUDE_CONFIG_DIR = path.join(dataDir, 'claude-config');
const runtime = require('../lib/session-runtime');
let hooks = null;
const init = runtime.init;
runtime.init = given => { hooks = given; return init(given); }; // the handlers session-events.js registers
const service = require('../lib/session-service');
const store = require('../lib/session-store');

const cleanup = () => { fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(projectDir, { recursive: true, force: true }); };
after(cleanup);
process.on('exit', cleanup);

const sent = [];
runtime.requestIfLive = (id, subtype, payload) => { sent.push({ id, subtype, payload }); return Promise.resolve({}); };
const make = options => store.create({ name: 'x', cwd: projectDir, mode: 'default', options }).id;

describe('onModeChange with session limits', () => {
  test('safe mode: bypassPermissions is not stored, the CLI is sent back to default, once for repeated reports', () => {
    const id = make({ safeMode: true });
    sent.length = 0;
    hooks.onModeChange(id, 'bypassPermissions');
    hooks.onModeChange(id, 'bypassPermissions');
    assert.equal(store.get(id).mode, 'default');
    assert.deepEqual(sent, [{ id, subtype: 'set_permission_mode', payload: { mode: 'default' } }]);
  });
  test('after an allowed report the next refused one is pulled back again', () => {
    const id = make({ safeMode: true });
    sent.length = 0;
    hooks.onModeChange(id, 'auto');
    hooks.onModeChange(id, 'plan');
    assert.equal(store.get(id).mode, 'plan');
    hooks.onModeChange(id, 'auto');
    assert.equal(store.get(id).mode, 'default');
    assert.equal(sent.length, 2);
  });
  test('restricted refuses only bypassPermissions; an unlimited session keeps what the CLI reports', () => {
    const restricted = make({ restricted: true }), free = make({});
    sent.length = 0;
    hooks.onModeChange(restricted, 'auto');
    hooks.onModeChange(free, 'bypassPermissions');
    assert.equal(store.get(restricted).mode, 'auto');
    assert.equal(store.get(free).mode, 'bypassPermissions');
    assert.deepEqual(sent, []);
    hooks.onModeChange(restricted, 'bypassPermissions');
    assert.equal(store.get(restricted).mode, 'default');
    assert.equal(sent.length, 1);
  });
});

describe('the pull-back is re-armed', () => {
  test('a process exit (restart) lets the next refused report send it again', () => {
    const id = make({ safeMode: true });
    sent.length = 0;
    hooks.onModeChange(id, 'auto');
    hooks.onExit(id, { duringTurn: false });
    hooks.onModeChange(id, 'auto');
    assert.equal(sent.length, 2);
  });
  test('a rejected request, or no live process, lets the next refused report retry', async () => {
    const id = make({ safeMode: true });
    const original = runtime.requestIfLive;
    const logged = console.error;
    console.error = () => {};
    try {
      runtime.requestIfLive = () => Promise.reject(new Error('gone'));
      hooks.onModeChange(id, 'auto');
      await new Promise(resolve => setImmediate(resolve));
      sent.length = 0;
      runtime.requestIfLive = original;
      hooks.onModeChange(id, 'auto');
      assert.equal(sent.length, 1);
      runtime.requestIfLive = () => null;
      const other = make({ safeMode: true });
      hooks.onModeChange(other, 'auto');
      runtime.requestIfLive = original;
      sent.length = 0;
      hooks.onModeChange(other, 'auto');
      assert.equal(sent.length, 1);
    } finally { runtime.requestIfLive = original; console.error = logged; }
  });
});

describe('fork of a session whose mode its limits refuse', () => {
  test('the fork starts in default and the response says so; an unchanged mode has no notice', () => {
    const config = { defaultCwd: projectDir };
    const source = store.create({ name: 's', cwd: projectDir, mode: 'bypassPermissions', claudeSessionId: 'c1', options: { restricted: true } });
    const fork = service.forkSession(source.id, config);
    assert.equal(fork.mode, 'default');
    assert.match(fork.notice, /default/);
    const plain = store.create({ name: 'p', cwd: projectDir, mode: 'plan', claudeSessionId: 'c2', options: { restricted: true } });
    assert.equal(service.forkSession(plain.id, config).notice, undefined);
  });
});
