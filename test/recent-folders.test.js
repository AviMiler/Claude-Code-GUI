const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.CLAUDE_GUI_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'recent-folders-'));
const { read, write, clean } = require('../lib/recent-folders');

test('clean keeps unique non-empty strings, at most 5', () => {
  assert.deepEqual(clean(['/a', '/a', '', 3, '/b', '/c', '/d', '/e', '/f']), ['/a', '/b', '/c', '/d', '/e']);
  assert.deepEqual(clean('x'), []);
});

test('the list is saved to the data folder and read back', () => {
  assert.deepEqual(read(), []);
  write(['/x', '/y']);
  assert.deepEqual(read(), ['/x', '/y']);
  assert.ok(fs.existsSync(path.join(process.env.CLAUDE_GUI_DATA, 'recent-folders.json')));
});
