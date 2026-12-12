// The JSON editor helpers (public/js/panels/json-assist.js): syntax error position, Enter auto-indent, formatting.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const load = () => import(pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'panels', 'json-assist.js')).href);

test('jsonError: valid, empty and broken text', async () => {
  const { jsonError } = await load();
  assert.equal(jsonError('{"a":1}'), null);
  assert.equal(jsonError('  \n'), null);
  const bad = jsonError('{\n  "a": 1,\n  "b": \n}');
  assert.ok(bad && bad.line === 4, JSON.stringify(bad));
  assert.ok(jsonError('{"a":1,}'));
});

test('enterIndent: keeps indent, deepens after an opener, splits {|}', async () => {
  const { enterIndent } = await load();
  assert.deepEqual(enterIndent('  "a": 1', 8, 8), { value: '  "a": 1\n  ', caret: 11 });
  assert.deepEqual(enterIndent('{', 1, 1), { value: '{\n  ', caret: 4 });
  const split = enterIndent('{}', 1, 1);
  assert.equal(split.value, '{\n  \n}');
  assert.equal(split.caret, 4);
  assert.equal(enterIndent('  "a": [}', 8, 8).value.includes('\n    \n  }'), true);
});

test('formatJson: two-space indent, null for broken text', async () => {
  const { formatJson } = await load();
  assert.equal(formatJson('{"a":[1,2]}'), '{\n  "a": [\n    1,\n    2\n  ]\n}\n');
  assert.equal(formatJson('{'), null);
});
