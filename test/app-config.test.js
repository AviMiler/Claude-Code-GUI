const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'app-config-test-'));
process.env.CLAUDE_GUI_DATA = path.join(scratch, 'data');
process.env.CLAUDE_GUI_CONFIG = path.join(scratch, 'config.json');
const { APP_CONFIG_ROUTES, validateConfigText } = require('../lib/app-config/app-config-routes');
const [get, put, restart] = APP_CONFIG_ROUTES.map(route => route.handler);

test('GET on a missing file says it does not exist', () => {
  assert.deepEqual(get(), { path: process.env.CLAUDE_GUI_CONFIG, exists: false, canRestart: false, content: '' });
});

test('PUT saves valid text and asks for a restart; GET returns it', async () => {
  const content = '{ "port": 4000, "claudePath": "C:\\tools\\claude.exe" }'; // single backslashes are tolerated
  const answer = await put({ body: async () => ({ content }) });
  assert.equal(answer.restartRequired, true);
  assert.equal(get().content, `${content}\n`);
});

test('PUT refuses bad JSON, non-objects, bad port and bad env without touching the file', async () => {
  const before = get().content;
  for (const content of ['{ nope', '[]', '"x"', '{"port":0}', '{"port":"80"}', '{"env":[]}', 5]) {
    await assert.rejects(put({ body: async () => ({ content }) }), error => error.status === 400, String(content));
  }
  assert.equal(get().content, before);
});

test('validateConfigText returns the parsed object', () => assert.equal(validateConfigText('{"model":"m"}').model, 'm'));

test('restart is refused outside the desktop program and calls the hook inside it', () => {
  assert.throws(() => restart(), error => error.status === 501);
  let called = false;
  globalThis.claudeGuiRestart = () => { called = true; };
  assert.deepEqual(restart(), { ok: true });
  assert.equal(get().canRestart, true);
  return new Promise(resolve => setTimeout(() => { assert.equal(called, true); delete globalThis.claudeGuiRestart; resolve(); }, 300));
});
