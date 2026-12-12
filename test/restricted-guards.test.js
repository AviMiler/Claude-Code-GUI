// Tests for the one shared permission-mode refusal (lib/session-safe-mode.js modeRefusal, used by requireMode / createSession):
// a restricted session never gets bypassPermissions (answerPermission, createSession, fork), and the browser menus offer the same modes.
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-rg-'));
const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-rg-proj-'));
process.env.CLAUDE_GUI_DATA = dataDir;
process.env.CLAUDE_CONFIG_DIR = path.join(dataDir, 'claude-config');
const service = require('../lib/session-service');
const store = require('../lib/session-store');
const { requireMode } = require('../lib/session-common');

const config = { defaultCwd: projectDir };
const cleanup = () => { fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(projectDir, { recursive: true, force: true }); };
after(cleanup);
process.on('exit', cleanup);
const status = (fn, code) => assert.throws(fn, error => error.status === code);
const mode = id => store.get(id).mode;

describe('requireMode with the session limits', () => {
  test('restricted refuses only bypassPermissions', () => {
    status(() => requireMode('bypassPermissions', { restricted: true }), 400);
    for (const ok of ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk']) assert.equal(requireMode(ok, { restricted: true }), ok);
  });
  test('safe mode refuses bypassPermissions and auto, and the rest stays open', () => {
    status(() => requireMode('bypassPermissions', { safeMode: true }), 400);
    status(() => requireMode('auto', { safeMode: true }), 400);
    assert.equal(requireMode('dontAsk', { safeMode: true }), 'dontAsk');
  });
  test('no limits, or limits switched off: every valid mode, and "manual" is "default"', () => {
    assert.equal(requireMode('bypassPermissions'), 'bypassPermissions');
    assert.equal(requireMode('bypassPermissions', { restricted: false, safeMode: false }), 'bypassPermissions');
    assert.equal(requireMode('manual', { restricted: true }), 'default');
    status(() => requireMode('nonsense', {}), 400);
  });
  test('the refusal names the reason in Hebrew (restricted differs from safe mode)', () => {
    const message = fn => { try { fn(); } catch (error) { return error.message; } return ''; };
    assert.match(message(() => requireMode('bypassPermissions', { restricted: true })), /מוגבל/);
    assert.match(message(() => requireMode('bypassPermissions', { safeMode: true })), /בטוח/);
  });
});

describe('answerPermission', () => {
  const make = options => store.create({ name: 's', cwd: projectDir, mode: 'plan', options });
  test('a restricted session cannot be switched to bypassPermissions by an answer, and nothing changes', () => {
    const session = make({ restricted: true });
    status(() => service.answerPermission(session.id, 'r1', { behavior: 'allow', setMode: 'bypassPermissions' }), 400);
    assert.equal(mode(session.id), 'plan');
  });
  test('a mode it allows passes the check (then the request is not waiting: 404)', () => {
    const session = make({ restricted: true });
    status(() => service.answerPermission(session.id, 'r1', { behavior: 'allow', setMode: 'acceptEdits' }), 404);
  });
  test('safe mode still refuses auto here, and a plain session may take bypassPermissions past the check', () => {
    const safe = make({ safeMode: true });
    status(() => service.answerPermission(safe.id, 'r1', { behavior: 'allow', setMode: 'auto' }), 400);
    const plain = make({});
    status(() => service.answerPermission(plain.id, 'r1', { behavior: 'allow', setMode: 'bypassPermissions' }), 404);
  });
});

describe('createSession and fork', () => {
  test('restricted + bypassPermissions is created asking (default), restricted stays on', () => {
    const session = service.createSession({ cwd: projectDir, mode: 'bypassPermissions', options: { restricted: true } }, config);
    assert.equal(session.mode, 'default');
    assert.equal(session.restricted, true);
  });
  test('safe mode + auto is created asking; restricted + auto is left alone (the CLI does not refuse it)', () => {
    assert.equal(service.createSession({ cwd: projectDir, mode: 'auto', options: { safeMode: true } }, config).mode, 'default');
    assert.equal(service.createSession({ cwd: projectDir, mode: 'auto', options: { restricted: true } }, config).mode, 'auto');
  });
  test('a session without limits keeps bypassPermissions', () => {
    assert.equal(service.createSession({ cwd: projectDir, mode: 'bypassPermissions' }, config).mode, 'bypassPermissions');
  });
  test('a fork of a restricted session the CLI moved to bypassPermissions starts asking and keeps restricted', () => {
    const source = store.create({ name: 'src', cwd: projectDir, mode: 'bypassPermissions', claudeSessionId: 'abc-123', options: { restricted: true } });
    const fork = service.forkSession(source.id, config);
    assert.equal(fork.mode, 'default');
    assert.equal(fork.restricted, true);
    assert.equal(mode(source.id), 'bypassPermissions'); // the source is not touched
  });
});

describe('the browser offers the same modes (public/js/modes.js)', () => {
  const values = (modes, limits) => modes.availableModes([], limits).map(item => item.value);
  test('restricted hides bypassPermissions only; safe mode hides it and auto; no session hides nothing', async () => {
    const modes = await import('../public/js/modes.js');
    const all = ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk', 'bypassPermissions'];
    assert.deepEqual(values(modes, { restricted: true }), all.filter(value => value !== 'bypassPermissions'));
    assert.deepEqual(values(modes, { safeMode: true }), ['default', 'acceptEdits', 'plan', 'dontAsk']);
    assert.deepEqual(values(modes, { safeMode: true, restricted: true }), ['default', 'acceptEdits', 'plan', 'dontAsk']);
    assert.deepEqual(values(modes, undefined), all);
    assert.deepEqual(values(modes, null), all);
    assert.deepEqual(values(modes, {}), all);
  });
  test('the CLI list still narrows the result', async () => {
    const modes = await import('../public/js/modes.js');
    assert.deepEqual(modes.availableModes(['manual', 'plan', 'bypassPermissions'], { restricted: true }).map(item => item.value), ['default', 'plan']);
  });
});
