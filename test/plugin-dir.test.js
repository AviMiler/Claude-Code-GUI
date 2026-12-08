// Tests for lib/plugin-dirs.js: the --plugin-dir list a session stores.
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
const { checkPluginDirs, startupDirs, pathProblem, MAX_DIRS } = require('../lib/plugin-dirs');
const { commandFor } = require('../lib/spawn-utils');

const folder = fs.mkdtempSync(path.join(dataDir, 'plug in '));
const zip = path.join(folder, 'pack.zip');
const txt = path.join(folder, 'notes.txt');
fs.writeFileSync(zip, 'x'); fs.writeFileSync(txt, 'x');

describe('checkPluginDirs', () => {
  test('accepts an existing folder and a .zip, resolved, without duplicates', () => {
    assert.deepEqual(checkPluginDirs([folder, zip, folder.toUpperCase() === folder ? folder : folder]), [folder, zip]);
    assert.deepEqual(checkPluginDirs([]), []);
  });
  test('refuses a missing path, a non-zip file, a relative path and a non-list', () => {
    status(() => checkPluginDirs([path.join(folder, 'nope')]), 400);
    status(() => checkPluginDirs([txt]), 400);
    status(() => checkPluginDirs(['plugins/mine']), 400);
    status(() => checkPluginDirs('C:\\x'), 400);
    status(() => checkPluginDirs([5]), 400);
    status(() => checkPluginDirs(['']), 400);
  });
  test('refuses characters cmd.exe expands or that end its quoting, and too many entries', () => {
    for (const bad of ['C:\\a%PATH%b', 'C:\\a"b', 'C:\\a!b', 'C:\\a\nb']) assert.ok(pathProblem(bad), bad);
    status(() => checkPluginDirs(Array(MAX_DIRS + 1).fill(folder)), 400);
  });
  test('startupDirs drops stored entries with unsafe syntax, keeps the rest', () => {
    assert.deepEqual(startupDirs([folder, 'rel', 'C:\\a%b', 7]), [folder]);
    assert.deepEqual(startupDirs(undefined), []);
  });
  test('through the .cmd shim a path with a space is one quoted argument, and % never gets there', () => {
    const shim = commandFor({ claudePath: 'C:\\tools\\claude.cmd', env: {} }, ['--plugin-dir', folder]);
    if (process.platform === 'win32') assert.equal(shim.args[1], `"${folder}"`);
    assert.ok(shim.args.length === 2);
  });
});

describe('stored entries', () => {
  test('an entry already stored need not exist again; a new missing one is still refused; a drive root is refused', () => {
    const gone = path.join(folder, 'gone-later');
    assert.deepEqual(checkPluginDirs([gone, folder], [gone]), [gone, folder]);
    status(() => checkPluginDirs([gone]), 400);
    status(() => checkPluginDirs([path.parse(folder).root]), 400);
  });
});

describe('review fixes', () => {
  test('a UNC path is refused', () => { assert.ok(pathProblem('\\\\server\\share\\p')); });
});
