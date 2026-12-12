// forgetWorktree drops the record of ONE vanished worktree; another stale record (not the GUI's) survives. Real temp git repo.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { forgetWorktree, listedWorktrees, samePathKey } = require('../lib/git/worktree-paths');
const { removeWorktree } = require('../lib/git/worktree-remove');

const run = (cwd, ...args) => execFileSync('git', ['-c', 'user.email=a@b', '-c', 'user.name=n', ...args], { cwd, stdio: 'pipe' });

function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-forget-'));
  const root = path.join(base, 'repo');
  fs.mkdirSync(root);
  run(root, 'init', '-q');
  run(root, 'commit', '-q', '--allow-empty', '-m', 'i');
  const gui = path.join(root, '.claude', 'worktrees', 'gui');
  const foreign = path.join(base, 'foreign'); // e.g. on an unplugged drive
  run(root, 'worktree', 'add', '-q', '-b', 'gui', gui);
  run(root, 'worktree', 'add', '-q', '-b', 'foreign', foreign);
  return { base, root, gui, foreign };
}

describe('scoped worktree cleanup', () => {
  test('forgetWorktree removes only the named vanished entry', async () => {
    const { base, root, gui, foreign } = setup();
    fs.rmSync(gui, { recursive: true, force: true });
    fs.rmSync(foreign, { recursive: true, force: true });
    await forgetWorktree(root, gui);
    const listed = await listedWorktrees(root);
    assert.ok(!listed.includes(samePathKey(gui)));
    assert.ok(listed.includes(samePathKey(foreign)), 'a worktree the GUI does not own keeps its record');
    fs.rmSync(base, { recursive: true, force: true });
  });

  test('forgetWorktree never deletes a folder that still exists', async () => {
    const { base, root, gui } = setup();
    await forgetWorktree(root, gui);
    assert.ok(fs.existsSync(gui));
    assert.ok((await listedWorktrees(root)).includes(samePathKey(gui)));
    fs.rmSync(base, { recursive: true, force: true });
  });

  test('removeWorktree on a folder deleted by hand leaves other stale records alone', async () => {
    const { base, root, gui, foreign } = setup();
    fs.rmSync(gui, { recursive: true, force: true });
    fs.rmSync(foreign, { recursive: true, force: true });
    assert.deepEqual(await removeWorktree({ path: gui, root }), { removed: true });
    const listed = await listedWorktrees(root);
    assert.ok(!listed.includes(samePathKey(gui)));
    assert.ok(listed.includes(samePathKey(foreign)));
    fs.rmSync(base, { recursive: true, force: true });
  });
});
