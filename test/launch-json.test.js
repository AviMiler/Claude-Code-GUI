// The JSON-with-comments reader of .claude/launch.json (lib/preview/launch-json.js): // and /* */ comments, trailing commas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLaunchJson } = require('../lib/preview/launch-json');

test('line and block comments are ignored, wherever they stand', () => {
  const text = `// header
  {
    /* the version */ "version": "0.0.1", // trailing
    "configurations": [ /* none yet
       spanning lines */ ]
  } // end`;
  assert.deepEqual(parseLaunchJson(text), { version: '0.0.1', configurations: [] });
});

test('comment markers inside strings are text, not comments, including after escapes', () => {
  const text = '{ "url": "http://localhost:3000/a//b", "note": "/* not a comment */", "q": "say \\"hi\\" // still text", "back": "c:\\\\" } // real comment';
  assert.deepEqual(parseLaunchJson(text), { url: 'http://localhost:3000/a//b', note: '/* not a comment */', q: 'say "hi" // still text', back: 'c:\\' });
});

test('trailing commas before } and ] are dropped, also across whitespace and comments', () => {
  assert.deepEqual(parseLaunchJson('{ "a": [1, 2, ], "b": { "c": 1, }, }'), { a: [1, 2], b: { c: 1 } });
  assert.deepEqual(parseLaunchJson('{ "a": [1, // more later\n  /* gone */\n] }'), { a: [1] });
});

test('a comma inside a string is never removed, and a comma between values stays', () => {
  assert.deepEqual(parseLaunchJson('{ "a": ",]", "b": [1,2] }'), { a: ',]', b: [1, 2] });
});

test('a doubled comma or a leading comma is still an error (only a trailing one is forgiven)', () => {
  assert.throws(() => parseLaunchJson('[1,,]'), SyntaxError);
  assert.throws(() => parseLaunchJson('[,1]'), SyntaxError);
  assert.throws(() => parseLaunchJson('{,}'), SyntaxError);
});

test('an unterminated block comment is an error, not silently accepted', () => {
  assert.throws(() => parseLaunchJson('{"a":1} /* never closed'), SyntaxError);
});

test('a leading byte order mark (Notepad, PowerShell 5) is ignored', () => {
  assert.deepEqual(parseLaunchJson('\uFEFF{"a":1}'), { a: 1 });
  assert.deepEqual(parseLaunchJson('\uFEFF// c\r\n{"a":1}'), { a: 1 });
});

test('a line comment ends at CRLF as at LF, also at the very end of the text', () => {
  assert.deepEqual(parseLaunchJson('{ // c\r\n "a": 1 // d\r\n}'), { a: 1 });
  assert.deepEqual(parseLaunchJson('{"a":1} // last'), { a: 1 });
});

test('a string that never closes is an error', () => {
  assert.throws(() => parseLaunchJson('{"a": "abc'), SyntaxError);
  assert.throws(() => parseLaunchJson('{"a": "abc\\'), SyntaxError);
});

test('plain JSON and a BOM-free empty or broken text behave like JSON.parse', () => {
  assert.deepEqual(parseLaunchJson('{"a":[1,{"b":null}]}'), { a: [1, { b: null }] });
  assert.throws(() => parseLaunchJson(''), SyntaxError);
  assert.throws(() => parseLaunchJson('{"a": 1 "b": 2}'), SyntaxError);
  assert.throws(() => parseLaunchJson('{"a": 1} / 2'), SyntaxError);
});
