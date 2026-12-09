// The file context menu (public/js/context-menu/file-menu.js): its items for a file, the copy-file-name item, and the copy
// items a Files-pane folder row shares with it. The browser module runs here with a stubbed clipboard and page.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); // pulled in by the viewer's imports
const load = relative => import(pathToFileURL(path.join(__dirname, '..', 'public', 'js', relative)).href);

const session = { id: 's1', cwd: 'C:\\proj' };
const titles = entries => entries.map(entry => entry.title);
const byTitle = (entries, title) => entries.find(entry => entry.title === title);

/** Runs `fn` with a clipboard that records what is copied and a page that swallows the toast. */
async function withClipboard(t, fn) {
  const copied = [];
  const element = { dataset: {}, className: '', append() {}, remove() {}, setAttribute() {}, addEventListener() {} };
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async text => { copied.push(text); } } }, configurable: true });
  globalThis.document = { querySelector: () => element, createElement: () => element };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try { await fn(copied); } finally { delete globalThis.document; }
}

test('baseName is the last segment of a Windows or POSIX path', async () => {
  const { baseName } = await load('context-menu/paths.js');
  assert.equal(baseName('C:\\proj\\src\\a.js'), 'a.js');
  assert.equal(baseName('/home/me/proj/a b.txt'), 'a b.txt');
  assert.equal(baseName('src/deep/index.html'), 'index.html');
  assert.equal(baseName('README.md'), 'README.md');
  assert.equal(baseName('C:\\proj\\src\\'), 'src', 'a folder path with a trailing separator');
});

test('a file in the main pane gets the whole menu, the file name copy next to the path copies', async () => {
  const { fileMenuEntries } = await load('context-menu/file-menu.js');
  const { state } = await load('state.js');
  const { registerFilesOpener } = await load('files/open-in-files.js');
  const { registerPreviewOpener } = await load('preview/open-preview.js');
  const { registerTerminalOpener } = await load('terminal/open-in-terminal.js');
  [registerFilesOpener, registerPreviewOpener, registerTerminalOpener].forEach(register => register(() => {}));
  state.activeId = 's1';
  const entries = fileMenuEntries({ session, path: 'C:\\proj\\src\\a.html', inMain: true, insert: () => {} });
  assert.deepEqual(titles(entries), ['פתיחה בצופה', 'עריכה בחלונית הקבצים', 'תצוגה מקדימה', 'פתיחה בטרמינל', 'הצג בסייר הקבצים', 'פתח בעורך',
    'העתקת שם הקובץ', 'העתקת הנתיב המלא', 'העתקת הנתיב היחסי', 'הוספה לתיבת הכתיבה (@)']);
});

test('copying the file name puts only the last segment on the clipboard', async t => {
  const { fileMenuEntries } = await load('context-menu/file-menu.js');
  await withClipboard(t, async copied => {
    const entries = fileMenuEntries({ session, path: 'C:\\proj\\src\\my file.js', inMain: false, insert: null });
    await byTitle(entries, 'העתקת שם הקובץ').onSelect();
    await byTitle(entries, 'העתקת הנתיב המלא').onSelect();
    await byTitle(entries, 'העתקת הנתיב היחסי').onSelect();
    assert.deepEqual(copied, ['my file.js', 'C:\\proj\\src\\my file.js', 'src/my file.js']);
  });
});

test('in a split pane there is no editor, preview, terminal or @ item; outside the session folder the relative copy is disabled', async () => {
  const { fileMenuEntries } = await load('context-menu/file-menu.js');
  const entries = fileMenuEntries({ session, path: 'D:\\other\\a.js', inMain: false, insert: null });
  assert.deepEqual(titles(entries), ['פתיחה בצופה', 'הצג בסייר הקבצים', 'פתח בעורך', 'העתקת שם הקובץ', 'העתקת הנתיב המלא', 'העתקת הנתיב היחסי']);
  assert.equal(byTitle(entries, 'העתקת הנתיב היחסי').disabled, true);
});

test('a folder row of the Files pane copies the full and the relative path, and never the file name item', async () => {
  const { copyPathEntries } = await load('context-menu/file-menu.js');
  const entries = copyPathEntries(session, 'C:\\proj\\src');
  assert.deepEqual(titles(entries), ['העתקת הנתיב המלא', 'העתקת הנתיב היחסי']);
  assert.equal(entries[1].disabled, false);
});

test('joinPath uses the separator of the root: backslashes for a Windows root, slashes for a POSIX one', async () => {
  const { joinPath } = await load('context-menu/paths.js');
  assert.equal(joinPath('C:\\proj', 'src/a.js'), 'C:\\proj\\src\\a.js');
  assert.equal(joinPath('C:\\proj\\', 'src/deep/a.js'), 'C:\\proj\\src\\deep\\a.js', 'a trailing separator is not doubled');
  assert.equal(joinPath('/home/me/proj', 'src/a.js'), '/home/me/proj/src/a.js');
  assert.equal(joinPath('/home/me/proj/', 'a.js'), '/home/me/proj/a.js');
  assert.equal(joinPath('', 'src/a.js'), 'src/a.js');
});
