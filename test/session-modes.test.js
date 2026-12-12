// Tests for lib/session-modes.js: restricted, bare and pluginDirs (checks, fork copies, CLI args, restart keys).
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
process.env.CLAUDE_GUI_DATA = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));
const status = (fn, code) => assert.throws(fn, error => error.status === code);
const { modeChanges, modeArgs, FLAG_KEYS, COPIED_KEYS } = require('../lib/session-modes');
const { textChanges, copiedOptions } = require('../lib/session-options');
const { SETTING_KEYS, RESTART_KEYS } = require('../lib/session-setting-keys');
const { buildArgs } = require('../lib/cli-args');

const all = () => true, none = () => false;
const dir = fs.mkdtempSync(path.join(dataDir, 'plug-'));
const caps = flags => ({ version: '2.1.314', flags, permissionModes: ['default', 'plan'], commands: [], error: null });

describe('flags', () => {
  test('restricted and bare must be booleans (checked by textChanges)', () => {
    assert.deepEqual(FLAG_KEYS, ['restricted', 'bare']);
    status(() => textChanges({ restricted: 'yes' }, {}, {}), 400);
    status(() => textChanges({ bare: 1 }, {}, {}), 400);
    assert.deepEqual(textChanges({ restricted: true, bare: false }, {}, {}), { restricted: true, bare: false });
  });
  test('passed only when the CLI lists them', () => {
    const session = { restricted: true, bare: true };
    assert.deepEqual(modeArgs(session, all), ['--restricted', '--bare']);
    assert.deepEqual(modeArgs(session, none), []);
    assert.deepEqual(modeArgs(session, flag => flag === '--bare'), ['--bare']);
    assert.deepEqual(modeArgs({ restricted: false }, all), []);
  });
  test('restart keys, setting keys and fork copies include all three', () => {
    for (const key of ['restricted', 'bare', 'pluginDirs']) {
      assert.ok(SETTING_KEYS.includes(key) && RESTART_KEYS.includes(key) && COPIED_KEYS.includes(key), key);
    }
    assert.deepEqual(copiedOptions({ restricted: true, bare: false, pluginDirs: [dir], model: 'x' }), { restricted: true, bare: false, pluginDirs: [dir] });
  });
});

describe('restricted and the permission mode', () => {
  test('bypassPermissions is refused while restricted, from the stored value or the same patch', () => {
    status(() => modeChanges({ mode: 'bypassPermissions' }, { restricted: true }), 400);
    status(() => modeChanges({ mode: 'bypassPermissions', restricted: true }, {}), 400);
    assert.deepEqual(modeChanges({ mode: 'bypassPermissions', restricted: false }, { restricted: true }), {});
    assert.deepEqual(modeChanges({ mode: 'plan' }, { restricted: true }), {});
  });
  test('other modes stay allowed (auto is the CLI\'s call), and turning restricted on in bypass goes back to asking', () => {
    assert.deepEqual(modeChanges({ mode: 'auto' }, { restricted: true }), {});
    assert.deepEqual(modeChanges({ restricted: true }, { mode: 'bypassPermissions' }), { mode: 'default' });
    assert.deepEqual(textChanges({ restricted: true }, { mode: 'bypassPermissions' }, {}), { restricted: true, mode: 'default' });
    assert.deepEqual(modeChanges({ restricted: true }, { mode: 'plan' }), {});
  });
  test('safe mode and restricted together: both stored, nothing else changes', () => {
    assert.deepEqual(textChanges({ safeMode: true, restricted: true }, { mode: 'plan' }, {}), { safeMode: true, restricted: true });
  });
});

describe('pluginDirs', () => {
  test('stored checked, one --plugin-dir per entry, each its own argv item', () => {
    assert.deepEqual(modeChanges({ pluginDirs: [dir] }, {}), { pluginDirs: [dir] });
    status(() => modeChanges({ pluginDirs: [path.join(dir, 'gone')] }, {}), 400);
    assert.deepEqual(modeArgs({ pluginDirs: [dir, `${dir}2`] }, all), ['--plugin-dir', dir, '--plugin-dir', `${dir}2`]);
    assert.deepEqual(modeArgs({ pluginDirs: [dir] }, none), []);
    assert.deepEqual(modeArgs({ pluginDirs: ['rel', 'C:\\a%b'] }, all), []);
  });
  test('buildArgs puts the mode flags in the real argument list, only when listed', () => {
    const session = { id: 's1', mode: 'plan', addDirs: [], restricted: true, bare: true, pluginDirs: [dir] };
    const args = buildArgs(session, { model: '' }, caps(['--restricted', '--bare', '--plugin-dir']));
    assert.ok(args.includes('--restricted') && args.includes('--bare'));
    assert.equal(args[args.indexOf('--plugin-dir') + 1], dir);
    const old = buildArgs(session, { model: '' }, caps([]));
    assert.ok(!old.includes('--restricted') && !old.includes('--bare') && !old.includes('--plugin-dir'));
  });
});
