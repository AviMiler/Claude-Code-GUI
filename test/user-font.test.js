// The generated @font-face references the optional font file only when it exists.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { userFontCss } = require('../lib/static-files');

test('user font css: local only without the file, url with it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'font-'));
  try {
    assert.match(userFontCss(dir), /src: local\("Anthropic Sans"\);/);
    assert.doesNotMatch(userFontCss(dir), /url\(/);
    fs.mkdirSync(path.join(dir, 'fonts'));
    fs.writeFileSync(path.join(dir, 'fonts', 'AnthropicSans.woff2'), 'x');
    assert.match(userFontCss(dir), /local\("Anthropic Sans"\), url\("\.\.\/fonts\/AnthropicSans\.woff2"\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
