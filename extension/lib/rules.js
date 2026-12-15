/** Which skills a page should load: the user's rules (a part of the address, optionally a host) against the page's URL. Pure functions. */

/** Azure DevOps Server / TFS paths: the wiki, the repos, and work items / boards / pull requests / builds. The user can change them in the options. */
export const DEFAULT_RULES = [
  { label: 'ויקי TFS', match: '/_wiki/', host: '', skills: ['tfs-wiki'], auto: true },
  { label: 'קוד ב-TFS', match: '/_git/', host: '', skills: ['tfs-code-search'], auto: true },
  { label: 'פריטי עבודה, PR ובילדים ב-TFS', match: '/_workitems/|/_boards/|/pullrequest|/_build|/_releases', host: '', skills: ['tfs-access'], auto: true },
];

/** A "match" is a list of parts separated by "|"; a part between slashes (/…/i) is a regular expression, else a plain part of the address. */
function partMatches(part, url) {
  const regex = /^\/(.+)\/([a-z]*)$/.exec(part);
  if (regex && regex[1].length > 1 && part.length > 2 && /[\\^$*+?()[\]{}]/.test(regex[1])) {
    try { return new RegExp(regex[1], regex[2]).test(url); } catch { return false; }
  }
  return url.toLowerCase().includes(part.toLowerCase());
}

/** @returns {boolean} the rule applies to this URL */
export function ruleMatches(rule, url) {
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if (rule.host && !parsed.host.toLowerCase().includes(String(rule.host).toLowerCase())) return false;
  const parts = String(rule.match || '').split('|').map(part => part.trim()).filter(Boolean);
  return parts.some(part => partMatches(part, url));
}

/** @returns {{name:string, auto:boolean, reason:string}[]} the skills of every matching rule, each once (auto if any rule loads it by itself) */
export function skillsForUrl(rules, url) {
  const found = new Map();
  for (const rule of rules || []) {
    if (!ruleMatches(rule, url)) continue;
    for (const name of rule.skills || []) {
      const before = found.get(name);
      found.set(name, { name, auto: Boolean(before?.auto || rule.auto), reason: `לפי הכלל: ${rule.label || rule.match}` });
    }
  }
  return [...found.values()];
}

/** @returns {string} the server address with no trailing slash, or '' when it is not this machine's GUI (the server only answers 127.0.0.1 / localhost) */
export function cleanServerUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname) ? `http://${url.host}` : '';
  } catch { return ''; }
}
