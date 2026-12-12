// Starting a `program` dev server for real: the chosen port reaches the child as PORT and in --port / -p, a busy port is
// replaced (autoPort unset or true) or refused (autoPort false), and the status reports the port that is really used.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');

const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'dev-autoport-test-')));
process.env.CLAUDE_GUI_DATA = path.join(scratch, 'data');
process.env.CLAUDE_GUI_CONFIG = path.join(scratch, 'config.json');
fs.mkdirSync(process.env.CLAUDE_GUI_DATA, { recursive: true });
const store = require('../lib/session-store');
const { loadLaunch } = require('../lib/preview/launch-config');
const { startDevServer, listDevServers, stopSessionDevServers } = require('../lib/preview/dev-servers');

const GUI_PORT = 3999;
// Listens on the PORT variable and prints the port it got and the arguments after the script.
const SERVER = "const p=+process.env.PORT;require('http').createServer((q,s)=>s.end('ok')).listen(p,'127.0.0.1',()=>console.log('UP '+JSON.stringify({port:p,args:process.argv.slice(2)})))";

const listen = () => new Promise(resolve => { const s = net.createServer().listen(0, '127.0.0.1', () => resolve(s)); });
const freePort = async () => { const s = await listen(); const { port } = s.address(); await new Promise(resolve => s.close(resolve)); return port; };
const until = async (check, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await check()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };

/** A session whose launch.json has this one configuration (program server.js); returns the validated entry and the session. */
function prepare(configuration) {
  const root = fs.mkdtempSync(path.join(scratch, 'p-'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, 'server.js'), SERVER);
  fs.writeFileSync(path.join(root, '.claude', 'launch.json'), JSON.stringify({ version: '0.0.1', configurations: [{ name: 'web', program: 'server.js', ...configuration }] }));
  const session = store.create({ name: 's', cwd: root, mode: 'default' });
  const { configurations, error } = loadLaunch(session, GUI_PORT);
  assert.equal(error, null);
  return { session, entry: configurations[0] };
}
const state = session => listDevServers(session.id)[0];
const upLine = session => JSON.parse(state(session).log.map(l => l.text).find(t => t.startsWith('UP ')).slice(3));

test.after(() => { for (const s of store.list()) stopSessionDevServers(s.id, true); });

test('a free port is kept and the child gets it as PORT, even when the file sets its own PORT', async () => {
  const port = await freePort();
  const { session, entry } = prepare({ port, args: ['--port', String(port)], env: { PORT: '1' } });
  await startDevServer(session.id, entry, { env: {} });
  assert.ok(await until(() => state(session).ready), 'the port answers');
  assert.equal(state(session).port, port);
  assert.equal(state(session).url, `http://localhost:${port}/`);
  assert.deepEqual(upLine(session), { port, args: ['--port', String(port)] });
});

test('a busy port with autoPort unset: a free port is used for PORT, the arguments, the status and the url', async () => {
  for (const make of [port => ['--port', String(port)], port => [`--port=${port}`], port => ['-p', String(port)]]) {
    const busy = await listen();
    const { port } = busy.address();
    try {
      const { session, entry } = prepare({ port, args: make(port) });
      await startDevServer(session.id, entry, { env: {} });
      assert.ok(await until(() => state(session).ready), 'the new port answers');
      const actual = state(session).port;
      assert.notEqual(actual, port);
      assert.equal(state(session).url, `http://localhost:${actual}/`);
      assert.deepEqual(upLine(session), { port: actual, args: make(actual) });
      stopSessionDevServers(session.id, true);
    } finally { await new Promise(resolve => busy.close(resolve)); }
  }
});

test('a busy port with autoPort false is refused with 409 and nothing starts', async () => {
  const busy = await listen();
  const { port } = busy.address();
  try {
    const { session, entry } = prepare({ port, autoPort: false });
    await assert.rejects(startDevServer(session.id, entry, { env: {} }), { status: 409, message: new RegExp(`הפורט ${port} תפוס`) });
    assert.equal(state(session).status, 'failed');
    assert.equal(state(session).pid, null, 'no process was started');
  } finally { await new Promise(resolve => busy.close(resolve)); }
});

test('a failure while choosing the port marks the record failed, so the next click can start again', async () => {
  const { session, entry } = prepare({});
  await assert.rejects(startDevServer(session.id, { ...entry, port: 'not-a-port' }, { env: {} }), { status: 409, message: /הפורט/ });
  assert.equal(state(session).status, 'failed');
  assert.equal(state(session).pid, null);
  const port = await freePort();
  await startDevServer(session.id, { ...entry, port, url: `http://localhost:${port}/` }, { env: {} });
  assert.ok(await until(() => state(session).ready), 'a second start is not refused as already running');
});

test('a moved port without a --port / -p argument is logged, so a server that ignores PORT can be explained', async () => {
  const busy = await listen();
  const { port } = busy.address();
  try {
    const { session, entry } = prepare({ port });
    await startDevServer(session.id, entry, { env: {} });
    assert.ok(await until(() => state(session).ready));
    const lines = state(session).log.map(l => l.text);
    assert.ok(lines.some(text => /PORT/.test(text) && /\u05d7\u05d9\u05d9\u05d1/.test(text)), lines.join('\n'));
    stopSessionDevServers(session.id, true);
    const rewritten = prepare({ port, args: ['--port', String(port)] });
    await startDevServer(rewritten.session.id, rewritten.entry, { env: {} });
    assert.ok(await until(() => state(rewritten.session).ready));
    assert.ok(!state(rewritten.session).log.some(l => /חייב לקרוא/.test(l.text)), 'no warning when an argument was rewritten');
  } finally { await new Promise(resolve => busy.close(resolve)); }
});
