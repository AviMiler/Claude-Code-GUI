// Tests for the CLI-flag extension points: prompt-tool, stream-flags and buildArgs' `extra` parameter.
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
process.env.CLAUDE_GUI_DATA = dataDir;
const { buildArgs } = require('../lib/cli-args');
const { promptToolArgs } = require('../lib/cli-flags/prompt-tool');
const { streamFlagArgs } = require('../lib/cli-flags/stream-flags');

const caps = { version: '2.1.308', flags: [], permissionModes: ['default', 'plan'], commands: [], error: null };
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));

describe('cli-flags seams', () => {
  test('promptToolArgs always selects the stdio prompt tool', () => {
    assert.deepEqual(promptToolArgs({ id: 's1' }, () => true), ['--permission-prompt-tool', 'stdio']);
  });

  test('streamFlagArgs adds the hook-event and subagent-text flags only when listed (see hook-events.test.js)', () => {
    assert.deepEqual(streamFlagArgs(() => false), []);
    assert.deepEqual(streamFlagArgs(() => true), ['--include-hook-events', '--forward-subagent-text']);
  });

  test('buildArgs appends extra last, and nothing without it', () => {
    const session = { id: 's1', mode: 'plan', addDirs: [] };
    const plain = buildArgs(session, { model: '' }, caps);
    assert.deepEqual(buildArgs(session, { model: '' }, caps, ['--x', 'y']), [...plain, '--x', 'y']);
    assert.deepEqual(buildArgs(session, { model: '' }, caps, []), plain);
  });
});
