// Picking the port of a dev server (lib/preview/dev-port.js): a busy port is replaced by a free one unless autoPort is false,
// and the new number reaches the url and the --port / -p arguments.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');
const { choosePort, rewritePortArgs, withUrlPort, portAnswers } = require('../lib/preview/dev-port');

const listen = () => new Promise(resolve => { const s = net.createServer().listen(0, '127.0.0.1', () => resolve(s)); });
const closeAll = (...servers) => Promise.all(servers.map(s => new Promise(resolve => s.close(resolve))));

test('--port <n>, --port=<n> and -p <n> get the new number; everything else stays', () => {
  assert.deepEqual(rewritePortArgs(['--port', '3000'], 4567), ['--port', '4567']);
  assert.deepEqual(rewritePortArgs(['--port=3000'], 4567), ['--port=4567']);
  assert.deepEqual(rewritePortArgs(['-p', '3000'], 4567), ['-p', '4567']);
  assert.deepEqual(rewritePortArgs(['server.js', '--host', '0.0.0.1', '--port', '3000', '--open'], 4567), ['server.js', '--host', '0.0.0.1', '--port', '4567', '--open']);
  assert.deepEqual(rewritePortArgs(['--port', '1', '-p', '2'], 9), ['--port', '9', '-p', '9']);
});

test('a flag without a number, a lookalike flag or a non-numeric value is not touched', () => {
  for (const args of [['--port', 'abc'], ['--port'], ['-p'], ['--portal', '3000'], ['--port=3000x'], ['--port=abc'], ['-p=3000'], ['-pp', '3000'], ['x', '3000'], ['--port', '30 00']]) {
    assert.deepEqual(rewritePortArgs(args, 4567), args, args.join(' '));
  }
  const given = ['--port', '3000'];
  rewritePortArgs(given, 4567);
  assert.deepEqual(given, ['--port', '3000'], 'the input list is not changed');
});

test('the url keeps its scheme and host and gets the new port', () => {
  assert.equal(withUrlPort('http://localhost:3000/', 4567), 'http://localhost:4567/');
  assert.equal(withUrlPort('http://app.localhost:3000/', 4567), 'http://app.localhost:4567/');
  assert.equal(withUrlPort('https://[::1]:3000/', 4567), 'https://[::1]:4567/');
  assert.equal(withUrlPort('http://127.0.0.1/', 4567), 'http://127.0.0.1:4567/');
});

test('a free port is used as it is', async () => {
  const probe = await listen();
  const { port } = probe.address();
  await closeAll(probe);
  const input = { port, url: `http://localhost:${port}/`, args: ['--port', String(port)], autoPort: true };
  assert.deepEqual(await choosePort(input), { port, url: input.url, args: input.args });
});

test('a busy port with autoPort picks a free local port and rewrites the url and the arguments', async () => {
  const busy = await listen();
  const { port } = busy.address();
  try {
    const chosen = await choosePort({ port, url: `http://localhost:${port}/`, args: ['dev', '--port', String(port)], autoPort: true });
    assert.ok(!chosen.error);
    assert.notEqual(chosen.port, port);
    assert.ok(chosen.port >= 1 && chosen.port <= 65535);
    assert.equal(await portAnswers(chosen.port), false, 'the new port is free');
    assert.equal(chosen.url, `http://localhost:${chosen.port}/`);
    assert.deepEqual(chosen.args, ['dev', '--port', String(chosen.port)]);
  } finally { await closeAll(busy); }
});

test('a busy port with autoPort false is an error that names the port', async () => {
  const busy = await listen();
  const { port } = busy.address();
  try {
    const chosen = await choosePort({ port, url: `http://localhost:${port}/`, args: [], autoPort: false });
    assert.equal(chosen.port, undefined);
    assert.match(chosen.error, new RegExp(`הפורט ${port} תפוס`));
  } finally { await closeAll(busy); }
});
