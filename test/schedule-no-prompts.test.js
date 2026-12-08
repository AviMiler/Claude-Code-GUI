// Scheduled runs that never wait for a person: task validation, what a run's session gets, and the CLI prompt flags.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
process.env.CLAUDE_GUI_DATA = dataDir;
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));
const { validateTask } = require('../lib/schedule/schedule-validate');
const { promptToolArgs } = require('../lib/cli-flags/prompt-tool');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
process.on('exit', () => fs.rmSync(folder, { recursive: true, force: true }));
const rules = { modes: ['default', 'acceptEdits'], checkFolder: value => value, now: Date.UTC(2026, 10, 16) };
const good = { name: 'דוח', prompt: 'סכם', folder, schedule: { kind: 'daily', time: '09:00' } };
const has = flag => flag === '--permission-prompts';
const hasNot = () => false;

test('noPrompts defaults to off, accepts a boolean, keeps the stored value when absent, rejects other types', () => {
  assert.equal(validateTask(good, rules).noPrompts, false);
  assert.equal(validateTask({ ...good, noPrompts: true }, rules).noPrompts, true);
  assert.equal(validateTask({ ...good, noPrompts: false }, { ...rules, previous: { noPrompts: true } }).noPrompts, false);
  assert.equal(validateTask(good, { ...rules, previous: { noPrompts: true } }).noPrompts, true);
  for (const bad of ['yes', 1, null]) assert.throws(() => validateTask({ ...good, noPrompts: bad }, rules), error => error.status === 400);
});

test('a session without the option keeps the stdio prompt tool whatever the CLI lists', () => {
  assert.deepEqual(promptToolArgs({}, has), ['--permission-prompt-tool', 'stdio']);
  assert.deepEqual(promptToolArgs({ noPrompts: false }, has), ['--permission-prompt-tool', 'stdio']);
});

test('noPrompts + a CLI that lists --permission-prompts: "none" and no stdio tool', () => {
  assert.deepEqual(promptToolArgs({ noPrompts: true }, has), ['--permission-prompts', 'none']);
});

test('noPrompts on a CLI without the flag keeps today\'s behavior', () => {
  assert.deepEqual(promptToolArgs({ noPrompts: true }, hasNot), ['--permission-prompt-tool', 'stdio']);
});

const { runSettings } = require('../lib/schedule/no-prompts');
const caps = (flags, permissionModes) => ({ flags, permissionModes });

test('runSettings: flag wins, dontAsk is the fallback, otherwise nothing changes', () => {
  const task = { noPrompts: true, mode: 'acceptEdits' };
  assert.deepEqual(runSettings(task, caps(['--permission-prompts'], ['acceptEdits', 'dontAsk'])), { mode: 'acceptEdits', noPrompts: true });
  assert.deepEqual(runSettings(task, caps([], ['acceptEdits', 'dontAsk'])), { mode: 'dontAsk', noPrompts: false });
  assert.deepEqual(runSettings(task, caps([], ['acceptEdits'])), { mode: 'acceptEdits', noPrompts: false });
  assert.deepEqual(runSettings({ mode: 'plan' }, caps(['--permission-prompts'], ['dontAsk'])), { mode: 'plan', noPrompts: false });
});
