// Unit tests for the browser extension: the page-to-skill rules (extension/lib/rules.js), the outgoing message (public/js/ext/ext-context.js) and the framing header.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const rules = () => import('../extension/lib/rules.js');
const context = () => import('../public/js/ext/ext-context.js');

describe('skillsForUrl', () => {
  test('the default rules pick the TFS skills from the path', async () => {
    const { skillsForUrl, DEFAULT_RULES } = await rules();
    const names = url => skillsForUrl(DEFAULT_RULES, url).map(skill => skill.name);
    assert.deepEqual(names('http://tfs/Coll/Proj/_wiki/wikis/x/12/Page'), ['tfs-wiki']);
    assert.deepEqual(names('http://tfs/Coll/Proj/_git/repo?path=/a'), ['tfs-code-search']);
    assert.deepEqual(names('http://tfs/Coll/Proj/_workitems/edit/5'), ['tfs-access']);
    assert.deepEqual(names('https://example.org/'), []);
  });
  test('a host filter, a regex part and a bad regex', async () => {
    const { ruleMatches } = await rules();
    assert.equal(ruleMatches({ match: '/_git/', host: 'tfs' }, 'http://other/_git/x'), false);
    assert.equal(ruleMatches({ match: '/_git/', host: 'tfs' }, 'http://tfs01/_git/x'), true);
    assert.equal(ruleMatches({ match: '/_git\\/.+\\/pullrequest/i' }, 'http://h/_git/r/PullRequest/3'), true);
    assert.equal(ruleMatches({ match: '/([/' }, 'http://h/a'), false);
  });
  test('one skill from two rules is listed once and is auto if any rule says so', async () => {
    const { skillsForUrl } = await rules();
    const found = skillsForUrl([{ match: 'a', skills: ['s'], auto: false }, { match: 'a', skills: ['s'], auto: true }], 'http://h/a');
    assert.equal(found.length, 1);
    assert.equal(found[0].auto, true);
  });
});

describe('cleanServerUrl', () => {
  test('only this machine over http', async () => {
    const { cleanServerUrl } = await rules();
    assert.equal(cleanServerUrl(' http://127.0.0.1:3737/ '), 'http://127.0.0.1:3737');
    assert.equal(cleanServerUrl('http://localhost:3800/x'), 'http://localhost:3800');
    assert.equal(cleanServerUrl('http://evil.example:3737'), '');
    assert.equal(cleanServerUrl('https://127.0.0.1:3737'), '');
    assert.equal(cleanServerUrl('nonsense'), '');
  });
});

describe('buildOutgoing', () => {
  const page = { url: 'http://h/p', title: 'T', selection: 'sel', text: 'body' };
  const picks = over => ({ send: true, page: false, selection: true, skills: [], ...over });
  test('adds the address, the selection and the skill line after the text', async () => {
    const { buildOutgoing } = await context();
    const out = buildOutgoing('שאלה', page, picks({ skills: ['tfs-wiki'] }));
    assert.ok(out.startsWith('שאלה\n\n---\n'));
    assert.match(out, /כתובת: http:\/\/h\/p/);
    assert.match(out, /<selection>\nsel\n<\/selection>/);
    assert.doesNotMatch(out, /page-text/);
    assert.match(out, /הסקיל: tfs-wiki/);
  });
  test('page text only when ticked, and clipped', async () => {
    const { buildOutgoing, MAX_PAGE_CHARS } = await context();
    const out = buildOutgoing('x', { ...page, text: 'a'.repeat(MAX_PAGE_CHARS + 50) }, picks({ page: true }));
    assert.match(out, /<page-text>/);
    assert.match(out, /נחתך/);
  });
  test('leaves a slash command, an unticked bar and a missing page alone; ignores odd skill names', async () => {
    const { buildOutgoing, skillLine } = await context();
    assert.equal(buildOutgoing('/review', page, picks()), '/review');
    assert.equal(buildOutgoing('hi', page, picks({ send: false })), 'hi');
    assert.equal(buildOutgoing('hi', null, picks()), 'hi');
    assert.equal(skillLine(['ok-name', 'bad name; rm', 'ok-name']), 'לפני שתענה, טען בעזרת הכלי Skill את הסקיל: ok-name.');
  });
});

test('only the root page opened with ?ext=1 may be framed, and only by an extension', () => {
  const { framingFor } = require('../lib/static-files');
  assert.match(framingFor('/', '?ext=1')['Content-Security-Policy'], /frame-ancestors chrome-extension:/);
  assert.equal(framingFor('/', '')['X-Frame-Options'], 'DENY');
  assert.equal(framingFor('/js/app.js', '?ext=1')['X-Frame-Options'], 'DENY');
});
