/**
 * The GUI inside the browser extension's side panel (opened with ?ext=1 in the panel's frame): receives the open page from the
 * extension (postMessage), shows a bar above the message box where the user picks what goes along, and adds it to the message.
 */
import { h } from '../dom.js';
import { setChatWanted } from '../chat/chat-toggle.js';
import { buildOutgoing } from './ext-context.js';

const params = new URLSearchParams(location.search);
export const inExtension = params.get('ext') === '1' && window.parent !== window;
const KEY = 'claude-gui.ext-picks';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const picks = { send: saved.send !== false, page: saved.page === true, selection: true, skills: new Set() };
let context = null;
let render = () => {};

/** The message with the page context the user ticked; unchanged outside the extension or without a page. */
export function decorateOutgoing(text) {
  return inExtension ? buildOutgoing(text, context, { ...picks, skills: [...picks.skills] }) : text;
}

const toParent = type => window.parent.postMessage({ source: 'claude-gui', type }, '*');
const check = (label, on, change, title) => {
  const input = h('input', { type: 'checkbox', checked: on });
  input.addEventListener('change', () => change(input.checked));
  return h('label', { class: 'ext-check', title }, input, h('span', null, label));
};
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ send: picks.send, page: picks.page })); } catch { /* storage may be blocked */ } };

function drawBar(bar, insert) {
  if (!context) return bar.replaceChildren(h('span', { class: 'ext-empty' }, 'אין עמוד זמין (עמוד פנימי של הדפדפן, או שהתוסף עוד לא קרא את העמוד).'), refreshButton());
  const sel = context.selection || '';
  bar.replaceChildren(...[
    h('div', { class: 'ext-row' },
      check('', picks.send, on => { picks.send = on; remember(); render(); }, 'לצרף את פרטי העמוד להודעה'),
      h('span', { class: 'ext-title', title: context.url }, context.title || context.url), refreshButton()),
    picks.send && h('div', { class: 'ext-row ext-options' },
      check('טקסט העמוד', picks.page, on => { picks.page = on; remember(); }, 'מצרף את הטקסט הנראה בעמוד (עד 20,000 תווים)'),
      sel && check(`בחירה (${sel.length})`, picks.selection, on => { picks.selection = on; }, 'מצרף את הטקסט שסומן בעמוד'),
      h('button', { type: 'button', class: 'ext-quick', onClick: () => insert('סכם לי את העמוד', { replace: true }) }, 'סכם'),
      sel && h('button', { type: 'button', class: 'ext-quick', onClick: () => insert('הסבר לי את הטקסט שסימנתי', { replace: true }) }, 'הסבר בחירה')),
    picks.send && context.skills?.length ? h('div', { class: 'ext-row ext-skills' }, h('span', null, 'סקילים:'),
      ...context.skills.map(skill => check(skill.name, picks.skills.has(skill.name), on => { on ? picks.skills.add(skill.name) : picks.skills.delete(skill.name); }, skill.reason || 'נטען לפי כתובת העמוד'))) : null,
  ].filter(Boolean));
}
const refreshButton = () => h('button', { type: 'button', class: 'ext-quick', title: 'קריאה מחדש של העמוד', onClick: () => toParent('refresh') }, '↻');

/**
 * @param {{app:HTMLElement, area:HTMLElement, insert:(text:string, options?:object)=>void}} view the page's root, the composer's container and its insert
 */
export function startExtension({ app, area, insert }) {
  if (!inExtension) return;
  document.body.classList.add('ext');
  app.classList.add('sidebar-collapsed'); // a narrow panel: the session list opens from the top bar's button
  if (params.get('chat') !== '0') setChatWanted(true); // no project folder unless the panel's settings say so
  const bar = h('div', { class: 'ext-bar' });
  render = () => drawBar(bar, insert);
  area.querySelector('form.composer')?.before(bar);
  render();
  window.addEventListener('message', event => {
    if (event.source !== window.parent || !String(event.origin).startsWith('chrome-extension://') || event.data?.source !== 'claude-ext') return;
    const { type, context: next, text } = event.data;
    if (type === 'context' && next && typeof next === 'object') {
      context = next;
      picks.skills = new Set((next.skills || []).filter(skill => skill.auto).map(skill => skill.name)); // the rules' choice for this page
      picks.selection = true;
      render();
    } else if (type === 'ask' && typeof text === 'string') insert(text, { replace: true });
  });
  toParent('ready');
}
