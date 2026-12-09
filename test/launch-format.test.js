// The launch.json fields that follow the Claude Desktop docs: comments, autoVerify, program/args, default port, autoPort,
// url rules and attach entries, ${workspaceFolder}. Read through loadLaunch (the real reader and validator).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'launch-format-test-')));
process.env.CLAUDE_GUI_DATA = path.join(scratch, 'data');
process.env.CLAUDE_GUI_CONFIG = path.join(scratch, 'config.json');
const { loadLaunch } = require('../lib/preview/launch-config');

const GUI_PORT = 3737;
let n = 0;
/** A fresh session folder (with web/ and server.js, plus a sibling file outside it) holding this launch.json (an object is JSON). */
function folderWith(content) {
  const root = path.join(scratch, `p${++n}`);
  fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(root, 'web'), { recursive: true });
  fs.writeFileSync(path.join(root, 'server.js'), '// server\n');
  fs.writeFileSync(path.join(root, 'web', 'main.js'), '// web\n');
  fs.writeFileSync(path.join(scratch, 'outside.js'), '// outside\n');
  fs.writeFileSync(path.join(root, '.claude', 'launch.json'), typeof content === 'string' ? content : JSON.stringify(content));
  return root;
}
const load = content => loadLaunch({ cwd: folderWith(content) }, GUI_PORT);
const file = (...configurations) => ({ version: '0.0.1', configurations });
const run = extra => file({ name: 'web', runtimeExecutable: 'node', runtimeArgs: ['x.js'], ...extra });
const script = extra => file({ name: 'web', program: 'server.js', ...extra });
const first = content => { const result = load(content); assert.equal(result.error, null, result.error); return result.configurations[0]; };
const refused = (content, pattern) => { const result = load(content); assert.match(result.error || '', pattern, JSON.stringify(content)); assert.deepEqual(result.configurations, []); };

test('a file with a byte order mark loads', () => {
  const [web] = load('\uFEFF' + JSON.stringify(run({ port: 4000 }))).configurations;
  assert.equal(web.port, 4000);
});

test('a file with comments and trailing commas loads; // inside a string stays', () => {
  const text = `// project servers
  {
    "version": "0.0.1", /* schema */
    "configurations": [
      { "name": "web", "runtimeExecutable": "node", "runtimeArgs": ["a//b.js",], "url": "http://localhost:4000", },
    ],
  }`;
  const [web] = load(text).configurations;
  assert.deepEqual(web.args, ['a//b.js']);
  assert.equal(web.url, 'http://localhost:4000/');
});

test('autoVerify is accepted and changes nothing; a non-boolean is refused', () => {
  const plain = first(run({}));
  const withFlag = first({ ...run({}), autoVerify: true });
  const bare = entry => ({ ...entry, hash: null, cwd: null }); // each call has its own folder
  assert.deepEqual(bare(withFlag), bare(plain));
  refused({ ...run({}), autoVerify: 'yes' }, /autoVerify/);
});

test('program + args run node on the script: the real script path comes first, node resolved like a bare "node"', () => {
  const root = folderWith(script({ args: ['--flag', 'x'] }));
  const entry = loadLaunch({ cwd: root }, GUI_PORT).configurations[0];
  const bare = loadLaunch({ cwd: folderWith(run({})) }, GUI_PORT).configurations[0];
  assert.equal(entry.program, bare.program, 'the same node as runtimeExecutable "node"');
  assert.deepEqual(entry.args, [path.join(root, 'server.js'), '--flag', 'x']);
  assert.equal(entry.executable, 'node');
});

test('program is relative to the entry cwd and must stay inside the session folder', () => {
  const root = folderWith(script({ cwd: 'web', program: 'main.js' }));
  assert.equal(loadLaunch({ cwd: root }, GUI_PORT).configurations[0].args[0], path.join(root, 'web', 'main.js'));
  for (const program of ['../outside.js', `..${path.sep}..${path.sep}outside.js`, path.join(scratch, 'outside.js'), 'C:\\Windows\\notepad.exe', '/etc/passwd', 'nope.js', 'web', '..']) {
    refused(script({ program }), /program/);
  }
});

test('a program reached through a link that leaves the session folder is refused', t => {
  const root = folderWith(script({ program: 'link/outside-run.js' }));
  fs.writeFileSync(path.join(scratch, 'outside-run.js'), '// outside\n');
  try { fs.symlinkSync(scratch, path.join(root, 'link'), 'junction'); } catch { t.skip('a link cannot be created here'); return; }
  assert.match(loadLaunch({ cwd: root }, GUI_PORT).error, /program/);
});

test('program and args use the same character rules as runtimeArgs', () => {
  refused(script({ args: ['%PATH%'] }), /%/);
  refused(script({ args: ['a\nb'] }), /args/);
  refused(script({ args: ['a\u2066b'] }), /args/);
  refused(script({ args: 'x' }), /args/);
  refused(script({ program: 'ser%ver.js' }), /program/);
  refused(script({ program: 'ser\u200Bver.js' }), /program/);
  refused(script({ program: '' }), /program/);
});

test('exactly one of runtimeExecutable / program; args only with program, runtimeArgs only with runtimeExecutable', () => {
  refused(file({ name: 'a', runtimeExecutable: 'node', program: 'server.js' }), /program/);
  refused(file({ name: 'a', runtimeExecutable: 'node', args: ['x'] }), /args/);
  refused(script({ runtimeArgs: ['x'] }), /runtimeArgs/);
  refused(file({ name: 'a' }), /runtimeExecutable|program/);
  refused(file({ name: 'a', port: 3000 }), /runtimeExecutable|program/);
});

test('the port defaults to 3000 for a command; a url gives its own port; a given port stays', () => {
  assert.equal(first(run({})).port, 3000);
  assert.equal(first(run({})).url, 'http://localhost:3000/');
  assert.equal(first(script({})).port, 3000);
  assert.equal(first(run({ url: 'http://localhost:5555' })).port, 5555);
  assert.equal(first(run({ port: 4321 })).port, 4321);
});

test('autoPort is a boolean; unset behaves as true; the hash covers an explicit false', () => {
  assert.equal(first(run({})).autoPort, true);
  assert.equal(first(run({ autoPort: true })).autoPort, true);
  assert.equal(first(run({ autoPort: false })).autoPort, false);
  const root = folderWith(run({}));
  const hashOf = content => { fs.writeFileSync(path.join(root, '.claude', 'launch.json'), JSON.stringify(content)); return loadLaunch({ cwd: root }, GUI_PORT).configurations[0].hash; };
  assert.notEqual(hashOf(run({ autoPort: false })), hashOf(run({})), 'same folder, only the flag differs');
  refused(run({ autoPort: 'false' }), /autoPort/);
  refused(run({ autoPort: 0 }), /autoPort/);
});

test('url is an origin only: a path, query or fragment is refused, a trailing slash is fine', () => {
  assert.equal(first(run({ url: 'http://localhost:4000/' })).url, 'http://localhost:4000/');
  assert.equal(first(run({ url: 'http://127.0.0.1:4000' })).url, 'http://127.0.0.1:4000/');
  assert.equal(first(run({ url: 'https://[::1]:4443' })).url, 'https://[::1]:4443/');
  for (const url of ['http://localhost:4000/app', 'http://localhost:4000/?x=1', 'http://localhost:4000?x=1', 'http://localhost:4000/#top', 'http://localhost:4000#top', 'http://localhost:4000//']) {
    refused(run({ url }), /url/);
  }
});

test('a url with a bad port, another scheme or a non-string is refused', () => {
  for (const url of ['http://localhost:0', 'http://localhost:99999', 'http://localhost:65536', 'ftp://localhost:21', 123, null, ['http://localhost:3000'], {}]) {
    refused(run({ url }), /url/);
  }
});

test('url and port together must agree', () => {
  assert.equal(first(run({ url: 'http://localhost:4000', port: 4000 })).port, 4000);
  refused(run({ url: 'http://localhost:4000', port: 4001 }), /url.*port|port.*url/);
});

test('*.localhost hosts are local; lookalikes, empty labels and other hosts are not', () => {
  assert.equal(first(run({ url: 'http://app.localhost:4000' })).url, 'http://app.localhost:4000/');
  assert.equal(first(run({ url: 'http://A.B.localhost:4000' })).url, 'http://a.b.localhost:4000/');
  for (const url of ['http://localhost.evil.com:4000', 'http://evil.localhost.com:4000', 'http://a..localhost:4000', 'http://.localhost:4000',
    'http://localhost.:4000', 'http://app.localhost.:4000', 'http://notlocalhost:4000', 'http://xn--a.localhost:4000/%2e', 'http://127.1:4000']) {
    assert.ok(load(run({ url })).error, url);
  }
});

test('a non-localhost url is refused on purpose and the message says so', () => {
  for (const url of ['http://example.com:3000', 'https://intranet.corp/app', 'http://192.168.1.5:3000', 'http://user:pw@localhost:3000']) {
    refused(run({ url }), /url/);
  }
  assert.match(load(run({ url: 'http://example.com:3000' })).error, /בכוונה/);
});

test('an entry with only a url is an attach entry: no command, the url shown, nothing to resolve', () => {
  const [attach] = load(file({ name: 'docs', url: 'http://docs.localhost:6006' })).configurations;
  assert.equal(attach.attach, true);
  assert.equal(attach.url, 'http://docs.localhost:6006/');
  assert.equal(attach.port, 6006);
  assert.equal(attach.program, undefined);
  assert.match(attach.hash, /^[0-9a-f]{64}$/);
  assert.equal(first(run({})).attach, false);
});

test('an attach entry takes no command fields; its port must agree with the url; the GUI port is still refused', () => {
  for (const extra of [{ runtimeArgs: ['x'] }, { args: ['x'] }, { env: { A: 'b' } }, { cwd: 'web' }, { autoPort: true }]) {
    refused(file({ name: 'a', url: 'http://localhost:6006', ...extra }), /שדה לא נתמך/);
  }
  assert.equal(load(file({ name: 'a', url: 'http://localhost:6006', port: 6006 })).error, null);
  refused(file({ name: 'a', url: 'http://localhost:6006', port: 6007 }), /port/);
  refused(file({ name: 'a', url: `http://localhost:${GUI_PORT}` }), /הממשק/);
});

test('${workspaceFolder} at the start of cwd means the session folder', () => {
  const root = folderWith(run({ cwd: '${workspaceFolder}/web' }));
  assert.equal(loadLaunch({ cwd: root }, GUI_PORT).configurations[0].cwd, path.join(root, 'web'));
  const same = folderWith(run({ cwd: '${workspaceFolder}' }));
  assert.equal(loadLaunch({ cwd: same }, GUI_PORT).configurations[0].cwd, same);
  const back = folderWith(run({ cwd: '${workspaceFolder}\\web' }));
  assert.equal(loadLaunch({ cwd: back }, GUI_PORT).configurations[0].cwd, path.join(back, 'web'));
});

test('${workspaceFolder} cannot lead outside, and no other variable or position is accepted', () => {
  for (const cwd of ['${workspaceFolder}/..', '${workspaceFolder}/../p1', '${workspaceFolder}/missing', 'web/${workspaceFolder}', '${workspaceFolder}web',
    '${HOME}/web', '${workspaceFolder}/${workspaceFolder}', '${workspaceRoot}', '$' + '{workspaceFolder']) {
    assert.ok(load(run({ cwd })).error, cwd);
  }
});

test('program resolves against an expanded ${workspaceFolder} cwd', () => {
  const root = folderWith(script({ cwd: '${workspaceFolder}/web', program: 'main.js' }));
  assert.equal(loadLaunch({ cwd: root }, GUI_PORT).configurations[0].args[0], path.join(root, 'web', 'main.js'));
});
