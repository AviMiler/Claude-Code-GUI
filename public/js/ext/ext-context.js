/** What the browser extension adds to a message: the open page's details, the chosen page text / selection and the skills to load. Pure functions. */

export const MAX_PAGE_CHARS = 20000;

const clip = (text, max) => (text.length > max ? `${text.slice(0, max)}\n…(נחתך, ${text.length} תווים)` : text);

/** @param {string[]} skills @returns {string} the instruction line that makes Claude load the skills, or '' */
export function skillLine(skills) {
  const names = [...new Set((skills || []).filter(name => typeof name === 'string' && /^[\w:.-]+$/.test(name)))];
  return names.length ? `לפני שתענה, טען בעזרת הכלי Skill את ${names.length === 1 ? 'הסקיל' : 'הסקילים'}: ${names.join(', ')}.` : '';
}

/**
 * @param {string} text what the user typed
 * @param {{url?:string, title?:string, selection?:string, text?:string}|null} context the page, as the extension read it
 * @param {{send:boolean, page:boolean, selection:boolean, skills:string[]}} picks what the user ticked in the bar
 * @returns {string} the message to send; a "/command" or an empty context leaves the text untouched
 */
export function buildOutgoing(text, context, picks) {
  if (!context || !picks.send || text.trimStart().startsWith('/')) return text;
  const lines = ['[הקשר מהדפדפן]', `כתובת: ${context.url || ''}`, `כותרת: ${context.title || ''}`];
  if (picks.selection && context.selection) lines.push('<selection>', clip(context.selection, MAX_PAGE_CHARS), '</selection>');
  if (picks.page && context.text) lines.push('<page-text>', clip(context.text, MAX_PAGE_CHARS), '</page-text>');
  const skills = skillLine(picks.skills);
  if (skills) lines.push(skills);
  return `${text}\n\n---\n${lines.join('\n')}`;
}
