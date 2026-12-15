/** Which skills a page should load: the user's rules (a part of the address, optionally a host) against the page's URL, and the options page's check of a rule. Pure functions. */

/** Azure DevOps Server / TFS paths: the wiki, the repos, and work items / boards / pull requests / builds. The user can change them in the options. */
export const DEFAULT_RULES = [
  { label: 'ויקי TFS', match: '/_wiki/', host: '', skills: ['tfs-wiki'], auto: true },
  { label: 'קוד ב-TFS', match: '/_git/', host: '', skills: ['tfs-code-search'], auto: true },
  { label: 'פריטי עבודה, PR ובילדים ב-TFS', match: '/_workitems/|/_boards/|/pullrequest|/_build|/_releases', host: '', skills: ['tfs-access'], auto: true },
];

/** A skill name the message may carry (the GUI's ext-context.js skillLine keeps the same rule). */
export const SKILL_NAME = /^[\w:.-]+$/;

/**
 * "/…/flags" is a regular expression only when the inside has a regex character, so a plain "/_git/" stays a plain part.
 * @param {string} text @returns {RegExp|null|undefined} the expression, null when the text is a plain part, undefined when it is a broken expression
 */
function regexOf(text) {
  const found = /^\/(.+)\/([a-z]*)$/.exec(text);
  if (!found || !/[\\^$*+?()[\]{}]/.test(found[1])) return null;
  try { return new RegExp(found[1], found[2]); } catch { return undefined; }
}

/** @param {string} match @returns {string[]} one whole regular expression (it may contain "|"), else the parts between "|" */
function partsOf(match) {
  const whole = String(match || '').trim();
  if (regexOf(whole) !== null) return [whole];
  return whole.split('|').map(part => part.trim()).filter(Boolean);
}

function partMatches(part, url) {
  const regex = regexOf(part);
  if (regex === undefined) return false;
  return regex ? regex.test(url) : url.toLowerCase().includes(part.toLowerCase());
}

/** @returns {boolean} the rule applies to this URL */
export function ruleMatches(rule, url) {
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if (rule.host && !parsed.host.toLowerCase().includes(String(rule.host).toLowerCase())) return false;
  return partsOf(rule.match).some(part => partMatches(part, url));
}

/** @returns {{name:string, auto:boolean, reason:string}[]} the skills of every matching rule, each once (auto if any rule loads it by itself) */
export function skillsForUrl(rules, url) {
  const found = new Map();
  for (const rule of Array.isArray(rules) ? rules : []) {
    if (!rule || !ruleMatches(rule, url)) continue;
    for (const name of Array.isArray(rule.skills) ? rule.skills : []) {
      if (typeof name !== 'string' || !SKILL_NAME.test(name)) continue;
      const before = found.get(name);
      found.set(name, { name, auto: Boolean(before?.auto || rule.auto), reason: before?.reason || `לפי הכלל: ${rule.label || rule.match}` });
    }
  }
  return [...found.values()];
}

/**
 * The options page's check before saving.
 * @param {{match?:string, skills?:string[]}} rule @returns {string} what is wrong with the rule (Hebrew), or '' when it can be saved
 */
export function ruleProblem(rule) {
  const parts = partsOf(rule.match);
  if (!parts.length) return 'חסר "חלק מהכתובת"';
  const broken = parts.find(part => regexOf(part) === undefined);
  if (broken) return `ביטוי רגולרי לא תקין: ${broken}`;
  const skills = Array.isArray(rule.skills) ? rule.skills : [];
  if (!skills.length) return 'חסרים סקילים';
  const bad = skills.find(name => !SKILL_NAME.test(name));
  return bad ? `שם סקיל לא תקין: "${bad}" (רק אותיות לטיניות, ספרות, _ - . :)` : '';
}

/** @returns {string} the server address with no trailing slash, or '' when it is not this machine's GUI (the server only answers 127.0.0.1 / localhost) */
export function cleanServerUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname) ? `http://${url.host}` : '';
  } catch { return ''; }
}
