/** Helpers for the JSON editors (settings files): a syntax check with line and column, auto-indent on Enter, and pretty-printing. Pure functions plus one wiring function. */

/** Offset of the first character that breaks JSON syntax (a small scanner: engines differ in whether their message says where). */
function errorOffset(text) {
  let i = 0;
  const space = () => { while (/\s/.test(text[i] ?? '')) i++; };
  const fail = () => { throw i; };
  const literal = word => { if (text.startsWith(word, i)) i += word.length; else fail(); };
  function value() {
    space();
    const c = text[i];
    if (c === '{') {
      i++; space();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        space(); if (text[i] !== '"') fail(); string(); space();
        if (text[i] !== ':') fail(); i++; value(); space();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return; }
        fail();
      }
    } else if (c === '[') {
      i++; space();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        value(); space();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return; }
        fail();
      }
    } else if (c === '"') string();
    else if (c === 't') literal('true');
    else if (c === 'f') literal('false');
    else if (c === 'n') literal('null');
    else {
      const number = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
      if (!number) fail(); i += number[0].length;
    }
  }
  function string() {
    i++;
    for (;;) {
      const c = text[i];
      if (c === undefined || c === '\n') fail();
      if (c === '"') { i++; return; }
      i += c === '\\' ? 2 : 1;
    }
  }
  try { value(); space(); if (i < text.length) fail(); } catch (at) { if (typeof at === 'number') return at; throw at; }
  return -1;
}

/** @returns {{message:string, line:number, column:number}|null} null when the text is valid JSON (an empty text counts as `{}`). */
export function jsonError(text) {
  if (!text.trim()) return null;
  try { JSON.parse(text); return null; } catch (error) {
    const raw = String(error.message);
    let line = 0, column = 0;
    const pair = raw.match(/line (\d+) column (\d+)/);
    const position = raw.match(/position (\d+)/);
    if (pair) { line = Number(pair[1]); column = Number(pair[2]); }
    else {
      const at = position ? Number(position[1]) : errorOffset(text);
      if (at >= 0) { const before = text.slice(0, at); line = before.split('\n').length; column = before.length - before.lastIndexOf('\n'); }
    }
    return { message: raw.replace(/, ".*" is not valid JSON$/s, '').replace(/\s*\((line \d+ column \d+)\)/, '').replace(/ in JSON at position \d+/, ''), line, column };
  }
}

/** Enter: keep the line's indent, one level deeper after `{` or `[`, and split `{|}` so the closer gets its own line. */
export function enterIndent(value, start, end, unit = '  ') {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const indent = value.slice(lineStart, start).match(/^[ \t]*/)[0];
  const before = value.slice(0, start).trimEnd().slice(-1);
  const after = value.slice(end).match(/^[ \t]*(\S)?/)[1];
  const opens = before === '{' || before === '[';
  const deeper = indent + (opens ? unit : '');
  const closes = opens && (after === '}' || after === ']');
  const insert = `\n${deeper}${closes ? `\n${indent}` : ''}`;
  return { value: value.slice(0, start) + insert + value.slice(end), caret: start + 1 + deeper.length };
}

/** @returns {string|null} the text re-indented with two spaces, or null when it is not valid JSON. */
export function formatJson(text) {
  try { return `${JSON.stringify(JSON.parse(text || '{}'), null, 2)}\n`; } catch { return null; }
}

/** Auto-indent on Enter and a live syntax message for a textarea; `note` is the element that shows the message. Returns `check`. */
export function attachJsonAssist(area, note) {
  let timer = 0;
  function check() {
    const error = jsonError(area.value);
    area.classList.toggle('invalid', !!error);
    area.setAttribute('aria-invalid', error ? 'true' : 'false');
    note.hidden = !error;
    note.textContent = error ? `שגיאת תחביר${error.line ? ` (שורה ${error.line}, עמודה ${error.column})` : ''}: ${error.message}` : '';
    return error;
  }
  area.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(check, 250); });
  area.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    event.preventDefault();
    const { value, caret } = enterIndent(area.value, area.selectionStart, area.selectionEnd);
    area.value = value; area.setSelectionRange(caret, caret);
    area.dispatchEvent(new Event('input')); // keeps drafts and the live check in step
  });
  return check;
}
