/**
 * Reads the text of `.claude/launch.json` as JSON with comments (the file Claude Desktop writes): `//` and `/* *\/`
 * comments outside strings are dropped (a leading byte order mark too, which Notepad and PowerShell 5 write), and a comma right before `}` or `]` is forgiven. The result is plain JSON for
 * JSON.parse, so every value is still checked by launch-validate.js. Strings are copied whole, escapes included, so
 * `"http://x"` and `"a,]"` are never touched.
 */

/**
 * @param {string} text @returns {string} the text without comments and trailing commas
 * @throws {SyntaxError} a block comment that never closes
 */
function stripComments(text) {
  const out = [];
  let comma = -1; // index in `out` of a comma with nothing but blanks and comments after it
  let last = ''; // the last character that is not blank (a string counts as one value)
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      out.push(text.slice(i, end + 1));
      comma = -1;
      last = '"';
      i = end + 1;
    } else if (char === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
    } else if (char === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) throw new SyntaxError('הערה /* שלא נסגרה');
      out.push(' ');
      i = end + 2;
    } else {
      if ((char === '}' || char === ']') && comma >= 0) out[comma] = '';
      if (char === ',') comma = '[{,'.includes(last) ? -1 : out.length; // `[,]` and `[1,,]` stay errors
      else if (!/\s/.test(char)) comma = -1;
      if (!/\s/.test(char)) last = char;
      out.push(char);
      i += 1;
    }
  }
  return out.join('');
}

/** @param {string} text @returns {unknown} the parsed value @throws {SyntaxError} */
const parseLaunchJson = text => JSON.parse(stripComments(text.replace(/^\uFEFF/, '')));

module.exports = { parseLaunchJson };
