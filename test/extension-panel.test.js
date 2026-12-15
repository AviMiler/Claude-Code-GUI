// Unit tests for the browser extension's panel side: the in-page reader, the pinned selection, the GUI frame's origin checks
// (extension/lib/gui-frame.js), the GUI's parent-origin rule (public/js/ext/ext-link.js), the manifest and every relative import.
const { describe, test, mock, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const EXT = path.join(__dirname, '..', 'extension');

describe('readPage (runs inside the page)', () => {
  const withPage = (page, run) => {
    const saved = { document: global.document, location: global.location, getSelection: global.getSelection };
    Object.assign(global, page);
    try { return run(); } finally { Object.assign(global, saved); }
  };
  test('the light reading has no page text; the full one is cut and keeps the real length', async () => {
    const { readPage } = await import('../extension/lib/page-reader.js');
    const page = { document: { title: 'T', body: { innerText: 'abcdef' }, activeElement: null }, location: { href: 'http://h/' }, getSelection: () => ' sel ' };
    assert.deepEqual(withPage(page, () => readPage(4, false)), { title: 'T', url: 'http://h/', selection: 'sel' });
    assert.deepEqual(withPage(page, () => readPage(4, true)), { title: 'T', url: 'http://h/', selection: 'sel', text: 'abcd', textLength: 6 });
  });
  test('a selection inside a text box counts, and a huge selection is cut', async () => {
    const { readPage } = await import('../extension/lib/page-reader.js');
    const field = { tagName: 'TEXTAREA', value: 'hello world', selectionStart: 6, selectionEnd: 11 };
    const page = { document: { title: '', body: null, activeElement: field }, location: { href: 'http://h/' }, getSelection: () => '' };
    assert.equal(withPage(page, () => readPage(100, false)).selection, 'world');
    const big = { ...page, document: { ...page.document, activeElement: null }, getSelection: () => 'x'.repeat(50) };
    assert.equal(withPage(big, () => readPage(10, false)).selection.length, 10);
  });
  test('only http, https and file pages are scripted', async () => {
    const { scriptable } = await import('../extension/lib/page-reader.js');
    assert.equal(scriptable('https://a/'), true);
    assert.equal(scriptable('file:///c:/x.txt'), true);
    for (const url of ['chrome://extensions', 'edge://settings', 'chrome-extension://abc/x.html', 'about:blank', '', undefined]) assert.equal(scriptable(url), false);
  });
});

test('a right-click selection fills in only on its own page and only while the page has none', async () => {
  const { withPinnedSelection } = await import('../extension/lib/page-watch.js');
  const pin = { url: 'http://h/a', text: 'framed' };
  assert.equal(withPinnedSelection({ url: 'http://h/a', selection: '' }, pin).selection, 'framed');
  assert.equal(withPinnedSelection({ url: 'http://h/a', selection: 'own' }, pin).selection, 'own');
  assert.equal(withPinnedSelection({ url: 'http://h/b', selection: '' }, pin).selection, '');
  assert.equal(withPinnedSelection({ url: 'http://h/a', selection: '' }, null).selection, '');
});

describe('the GUI frame in the panel', () => {
  const saved = { window: global.window, fetch: global.fetch };
  after(() => Object.assign(global, saved));
  function setup(fetchResult) {
    const listeners = [];
    global.window = { addEventListener: (type, listener) => listeners.push(listener) };
    global.fetch = async () => { if (!fetchResult) throw new Error('refused'); return {}; };
    const sent = [];
    const contentWindow = { postMessage: (data, origin) => sent.push({ data, origin }) };
    const frame = { hidden: true, src: '', contentWindow };
    const notice = { dataset: {}, querySelectorAll: () => [] };
    const got = [];
    const emit = event => listeners.forEach(listener => listener(event));
    return { frame, notice, sent, got, emit, contentWindow };
  }
  test('a bad address, a server that is down (retried), and one that answers', async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const { createGuiFrame } = await import('../extension/lib/gui-frame.js');
      const bad = setup(true);
      await createGuiFrame({ ...bad, onMessage: () => {} }).load('http://evil.example', true);
      assert.equal(bad.notice.dataset.state, 'bad-url');
      const down = setup(false);
      await createGuiFrame({ ...down, onMessage: () => {} }).load('http://127.0.0.1:3737', true);
      assert.equal(down.notice.dataset.state, 'down');
      assert.equal(down.frame.src, '');
      const up = setup(true);
      await createGuiFrame({ ...up, onMessage: () => {} }).load('http://127.0.0.1:3737/', false);
      assert.equal(up.frame.src, 'http://127.0.0.1:3737/?ext=1&chat=0');
      assert.equal(up.notice.dataset.state, '');
      mock.timers.tick(10000); // no "ready" from the page: not a GUI that knows the panel
      assert.equal(up.notice.dataset.state, 'stale');
    } finally { mock.timers.reset(); }
  });
  test('messages count only from the frame with the server origin; nothing is sent before "ready"', async () => {
    const { createGuiFrame } = await import('../extension/lib/gui-frame.js');
    const env = setup(true);
    const gui = createGuiFrame({ ...env, onMessage: data => env.got.push(data.type) });
    await gui.load('http://127.0.0.1:3737', true);
    assert.equal(gui.post({ type: 'context' }), false);
    const ready = { source: 'claude-gui', type: 'ready' };
    env.emit({ source: {}, origin: 'http://127.0.0.1:3737', data: ready });
    env.emit({ source: env.contentWindow, origin: 'http://localhost:3737', data: ready });
    env.emit({ source: env.contentWindow, origin: 'http://127.0.0.1:3737', data: { source: 'other', type: 'ready' } });
    assert.equal(gui.isReady(), false);
    env.emit({ source: env.contentWindow, origin: 'http://127.0.0.1:3737', data: ready });
    assert.equal(gui.isReady(), true);
    assert.deepEqual(env.got, ['ready']);
    assert.equal(gui.post({ type: 'context' }), true);
    assert.deepEqual(env.sent, [{ data: { source: 'claude-ext', type: 'context' }, origin: 'http://127.0.0.1:3737' }]);
  });
});

test('the GUI talks only to an extension page that is its direct parent', async () => {
  const { extensionOrigin } = await import('../public/js/ext/ext-link.js');
  const id = 'abcdefghijklmnopabcdefghijklmnop';
  assert.equal(extensionOrigin({ ancestorOrigins: [`chrome-extension://${id}`] }, true), `chrome-extension://${id}`);
  assert.equal(extensionOrigin({ ancestorOrigins: [`chrome-extension://${id}`] }, false), '');
  assert.equal(extensionOrigin({ ancestorOrigins: ['https://evil.example'] }, true), '');
  assert.equal(extensionOrigin({ ancestorOrigins: ['chrome-extension://x'] }, true), '');
  assert.equal(extensionOrigin({}, true), '');
});

describe('manifest and files', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  test('MV3, Chrome 116+ (sidePanel.open) and every file it names exists', () => {
    assert.equal(manifest.manifest_version, 3);
    assert.ok(Number(manifest.minimum_chrome_version) >= 116);
    const named = [manifest.background.service_worker, manifest.side_panel.default_path, manifest.options_ui.page, ...Object.values(manifest.icons)];
    for (const file of named) assert.ok(fs.existsSync(path.join(EXT, file)), file);
    assert.equal(manifest.web_accessible_resources, undefined); // no web page may frame the panel
  });
  test('every relative import and page script resolves (a wrong path fails silently in the browser)', () => {
    const roots = [EXT, path.join(__dirname, '..', 'public', 'js', 'ext')];
    const files = roots.flatMap(root => fs.readdirSync(root, { recursive: true }).map(name => path.join(root, String(name))));
    for (const file of files.filter(name => /\.(js|html)$/.test(name))) {
      const text = fs.readFileSync(file, 'utf8');
      for (const [, ref] of text.matchAll(/(?:from\s+|src=)["'](\.{1,2}\/[^"']+|[\w-]+\.js)["']/g)) {
        assert.ok(fs.existsSync(path.join(path.dirname(file), ref)), `${path.relative(EXT, file)} -> ${ref}`);
      }
    }
  });
});
