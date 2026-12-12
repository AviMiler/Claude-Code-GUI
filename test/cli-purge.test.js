// Tests for lib/cli-purge.js and the purge entry of lib/cli-commands.js: only one known folder, only --dry-run / --yes.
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
const { refusal } = require('../lib/cli-commands');
const { checkPurge } = require('../lib/cli-purge');
const { rememberFolder } = require('../lib/known-folders');

const config = { claudePath: 'C:\\x\\claude.exe', defaultCwd: dataDir };
const known = fs.mkdtempSync(path.join(dataDir, 'proj-'));
const stranger = fs.mkdtempSync(path.join(dataDir, 'other-'));
rememberFolder(known);

describe('purge whitelist', () => {
  test('--dry-run and --yes pass, --all / -y / -i / --debug-file do not', () => {
    assert.equal(refusal(['purge', '--dry-run', known]), null);
    assert.equal(refusal(['purge', '--yes', known]), null);
    for (const option of ['--all', '-y', '-i', '--interactive', '--debug-file']) assert.ok(refusal(['purge', option, known]), option);
  });
});

describe('checkPurge', () => {
  test('a known folder is accepted and the folder goes last', () => {
    assert.deepEqual(checkPurge(['purge', '--yes', known], config), ['purge', '--yes', path.resolve(known)]);
    assert.deepEqual(checkPurge(['purge', '--dry-run', known], config), ['purge', '--dry-run', path.resolve(known)]);
    assert.deepEqual(checkPurge(['purge', known], config), ['purge', path.resolve(known)]);
  });
  test('the default folder counts as known', () => {
    assert.deepEqual(checkPurge(['purge', '--dry-run', dataDir], config), ['purge', '--dry-run', path.resolve(dataDir)]);
  });
  test('an unknown folder is 403; missing, relative, a file, none or two folders are 400', () => {
    status(() => checkPurge(['purge', stranger], config), 403);
    status(() => checkPurge(['purge', path.join(known, 'gone')], config), 400);
    status(() => checkPurge(['purge', 'relative/dir'], config), 400);
    status(() => checkPurge(['purge'], config), 400);
    status(() => checkPurge(['purge', known, stranger], config), 400);
    const file = path.join(known, 'f.txt'); fs.writeFileSync(file, 'x');
    status(() => checkPurge(['purge', file], config), 400);
  });
  test('refuses options outside the list even when called directly', () => {
    status(() => checkPurge(['purge', '--all'], config), 400);
    status(() => checkPurge(['purge', '--yes', '--all', known], config), 400);
  });
  test('behind a .cmd shim a path with % is refused here, with a clear error', () => {
    const shim = { ...config, claudePath: 'C:\\x\\claude.cmd' };
    const odd = path.join(known, '50%off'); fs.mkdirSync(odd);
    rememberFolder(odd);
    if (process.platform === 'win32') status(() => checkPurge(['purge', odd], shim), 400);
    assert.ok(checkPurge(['purge', odd], config));
  });
});

describe('dry-run with yes', () => {
  test('refused together: --yes deletes for real', () => { status(() => checkPurge(['purge', '--dry-run', '--yes', known], config), 400); });
});
