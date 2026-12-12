// Tests for what `claude purge --yes <folder>` does to the GUI's own session list (lib/purge-sessions.js, called by lib/cli-commands.js):
// the sessions of exactly that folder are deleted after a successful run; a dry run, a failure, other folders, worktree sessions and chats are left.
// A tiny script stands in for the CLI (exit code from FAKE_PURGE_CODE); nothing real is purged.
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-purge-'));
process.env.CLAUDE_GUI_DATA = path.join(root, 'data');
process.env.CLAUDE_CONFIG_DIR = path.join(root, 'claude-config');
const store = require('../lib/session-store');
const { runCliCommand } = require('../lib/cli-commands');
const { sessionsOfFolder } = require('../lib/purge-sessions');
const { rememberFolder } = require('../lib/known-folders');
const chatFolder = require('../lib/chat-folder');

const cleanup = () => fs.rmSync(root, { recursive: true, force: true });
after(cleanup);
process.on('exit', cleanup);

const dir = name => { const made = path.join(root, name); fs.mkdirSync(made, { recursive: true }); return made; };
const project = dir('project');
const elsewhere = dir('elsewhere');
const worktree = dir('project-worktree');
const script = path.join(root, process.platform === 'win32' ? 'fake-claude.cmd' : 'fake-claude.sh');
fs.writeFileSync(script, process.platform === 'win32' ? '@echo off\r\necho purged %*\r\nexit /b %FAKE_PURGE_CODE%\r\n' : '#!/bin/sh\necho purged "$@"\nexit ${FAKE_PURGE_CODE:-0}\n', { mode: 0o755 });
const config = code => ({ claudePath: script, defaultCwd: elsewhere, env: { FAKE_PURGE_CODE: String(code) } });

/** The five sessions of one scenario: two in the project (one running, one archived), one in a worktree of it, one elsewhere, one chat. */
function scenario() {
  for (const session of store.list()) store.remove(session.id);
  rememberFolder(project);
  const make = (name, cwd, extra = {}) => store.create({ name, cwd, mode: 'default', ...extra }).id;
  return {
    idle: make('idle', project), running: make('running', project, { options: { status: 'running' } }),
    archived: make('archived', project, { options: { archived: true } }),
    inWorktree: make('wt', worktree, { worktree: { path: worktree, branch: 'b', root: project, source: project } }),
    other: make('other', elsewhere), chat: make('chat', chatFolder.ensureChatFolder(), { chat: true }),
  };
}
const present = ids => Object.entries(ids).filter(([, id]) => store.get(id)).map(([name]) => name).sort();
const ALL = ['archived', 'chat', 'idle', 'inWorktree', 'other', 'running'];

describe('which sessions a purge of a folder removes', () => {
  const sessions = [
    { id: 'a', cwd: 'C:\\Work\\App' }, { id: 'b', cwd: 'c:/work/app/' }, { id: 'c', cwd: 'C:\\Work\\App\\sub' },
    { id: 'd', cwd: 'C:\\Work\\App', chat: true }, { id: 'e', cwd: 'C:\\Work\\App-wt', worktree: { source: 'C:\\Work\\App' } }, { id: 'f' },
  ];
  test('same folder (slashes, trailing slash and, on Windows, case do not matter); not a subfolder, a worktree of it, a chat or a session without a folder', () => {
    assert.deepEqual(sessionsOfFolder(sessions, 'C:\\Work\\App', true).map(session => session.id), ['a', 'b']);
  });
  test('off Windows the case counts', () => {
    assert.deepEqual(sessionsOfFolder(sessions, 'C:\\Work\\App', false).map(session => session.id), ['a']);
    assert.deepEqual(sessionsOfFolder(sessions, 'c:/work/app', false).map(session => session.id), ['b']);
  });
  test('the browser confirmation (public/js/purge-sessions.js) lists exactly the same sessions', async () => {
    const browser = await import('../public/js/purge-sessions.js');
    for (const windows of [true, false]) {
      for (const folder of ['C:\\Work\\App', 'c:/work/app', 'C:\\Work\\App\\sub', 'D:\\none']) {
        assert.deepEqual(browser.sessionsOfFolder(sessions, folder, windows).map(session => session.id),
          sessionsOfFolder(sessions, folder, windows).map(session => session.id), `${folder} windows=${windows}`);
      }
    }
  });
});

describe('purge --yes through runCliCommand', () => {
  test('success: the sessions of the folder (idle, running, archived) are deleted; worktree, other-folder and chat sessions stay', async () => {
    const ids = scenario();
    const result = await runCliCommand(config(0), { args: ['purge', '--yes', project], cwd: project });
    assert.equal(result.code, 0);
    assert.deepEqual([...result.removedSessions].sort(), [ids.idle, ids.running, ids.archived].sort());
    assert.deepEqual(present(ids), ['chat', 'inWorktree', 'other']);
  });
  test('a session whose delete throws is reported in failedSessions; the others are still deleted', async () => {
    const ids = scenario();
    const runtime = require('../lib/session-runtime');
    const kill = runtime.kill;
    runtime.kill = id => { if (id === ids.running) throw new Error('boom'); return kill(id); };
    const logged = console.error;
    console.error = () => {};
    try {
      const result = await runCliCommand(config(0), { args: ['purge', '--yes', project], cwd: project });
      assert.deepEqual(result.failedSessions, [ids.running]);
      assert.deepEqual([...result.removedSessions].sort(), [ids.idle, ids.archived].sort());
      assert.deepEqual(present(ids), ['chat', 'inWorktree', 'other', 'running']);
    } finally { runtime.kill = kill; console.error = logged; }
  });
  test('a failed purge (non-zero exit) deletes nothing', async () => {
    const ids = scenario();
    const result = await runCliCommand(config(3), { args: ['purge', '--yes', project], cwd: project });
    assert.equal(result.code, 3);
    assert.deepEqual(result.removedSessions || [], []);
    assert.deepEqual(present(ids), ALL);
  });
  test('a dry run deletes nothing', async () => {
    const ids = scenario();
    const result = await runCliCommand(config(0), { args: ['purge', '--dry-run', project], cwd: project });
    assert.equal(result.code, 0);
    assert.deepEqual(result.removedSessions || [], []);
    assert.deepEqual(present(ids), ALL);
  });
  test('a purge that could not start (the program is missing) deletes nothing', async () => {
    const ids = scenario();
    const result = await runCliCommand({ ...config(0), claudePath: path.join(root, 'missing', 'claude.exe') }, { args: ['purge', '--yes', project], cwd: project });
    assert.notEqual(result.code, 0);
    assert.deepEqual(present(ids), ALL);
  });
  test('other commands carry no removedSessions', async () => {
    scenario();
    const result = await runCliCommand(config(0), { args: ['doctor'], cwd: project });
    assert.equal('removedSessions' in result, false);
  });
});

describe('light rows after a purge', () => {
  test('a CLI conversation whose file the purge deleted is no longer listed (read from disk on every request)', () => {
    const { listConversations } = require('../lib/transcripts/conversation-index');
    const cfg = { env: {} };
    const folderDir = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', project.replace(/[^a-zA-Z0-9]/g, '-')); // how the CLI names a project's folder
    fs.mkdirSync(folderDir, { recursive: true });
    const file = path.join(folderDir, 'aaaa-1111.jsonl');
    fs.writeFileSync(file, `${JSON.stringify({ type: 'user', cwd: project, message: { role: 'user', content: 'hi' }, uuid: 'u1' })}\n`);
    assert.deepEqual(listConversations(cfg, new Set()).rows.map(row => row.id), ['aaaa-1111']);
    fs.rmSync(folderDir, { recursive: true, force: true }); // what the CLI's purge does
    assert.deepEqual(listConversations(cfg, new Set()).rows, []);
  });
});
