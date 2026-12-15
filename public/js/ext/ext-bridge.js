/**
 * The GUI inside the browser extension's side panel (opened with ?ext=1 in the panel's frame): receives the open page from the
 * extension (ext-link.js), shows the bar above the message box (ext-bar.js) where the user picks what goes along, and adds it
 * to the message with a fresh reading of the page (ext-context.js).
 */
import { h } from '../dom.js';
import { toast } from '../ui.js';
import { setChatWanted } from '../chat/chat-toggle.js';
import { buildOutgoing, isCommandText, isPageChange, stripContext } from './ext-context.js';
import { parentOrigin, toParent, onParent, requestPage } from './ext-link.js';
import { drawBar } from './ext-bar.js';

const params = new URLSearchParams(location.search);
/** Only in a frame whose parent is an extension page (location.ancestorOrigins), never in a normal tab. */
export const inExtension = params.get('ext') === '1' && Boolean(parentOrigin);
const KEY = 'claude-gui.ext-picks';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const picks = { send: saved.send !== false, page: saved.page === true, selection: true, skills: new Set() };
let context = null;
let render = () => {};
let insert = () => {};

const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ send: picks.send, page: picks.page })); } catch { /* storage may be blocked */ } };

/**
 * The message with the page context the user ticked, read again from the page at this moment (the page text only now).
 * @param {string} text @returns {Promise<string>} unchanged outside the extension, for a "/command" and without a page
 */
export async function decorateOutgoing(text) {
  if (!inExtension) return text;
  if (!context || !picks.send || isCommandText(stripContext(text))) return buildOutgoing(text, null, picks);
  const fresh = await requestPage(picks.page);
  if (!fresh) toast(`התוסף לא קרא את העמוד בזמן: נשלחים הפרטים האחרונים שנקראו${picks.page ? ', בלי טקסט העמוד' : ''}.`, 'error');
  return buildOutgoing(text, fresh || context, { ...picks, skills: [...picks.skills] });
}

function receive(data) {
  if (data.type === 'context' && data.context && typeof data.context === 'object') {
    if (isPageChange(context, data.context)) { // another page: the rules' choice of skills, the selection ticked again
      picks.skills = new Set((data.context.skills || []).filter(skill => skill.auto).map(skill => skill.name));
      picks.selection = true;
    }
    context = data.context;
    render();
  } else if (data.type === 'ask' && typeof data.text === 'string') insert(data.text, { replace: true });
}

/**
 * @param {{app:HTMLElement, area:HTMLElement, insert:(text:string, options?:object)=>void}} view the page's root, the composer's container and its insert
 * @returns {void}
 */
export function startExtension({ app, area, insert: put }) {
  if (!inExtension) return;
  insert = put;
  document.body.classList.add('ext');
  app.classList.add('sidebar-collapsed'); // a narrow panel: the session list opens from the top bar's button
  if (params.get('chat') !== '0') setChatWanted(true); // no project folder unless the panel's settings say so
  const bar = h('div', { class: 'ext-bar' });
  const changed = redraw => { remember(); if (redraw) render(); };
  render = () => drawBar(bar, { context, picks, insert, changed, refresh: () => toParent({ type: 'refresh' }) });
  area.querySelector('form.composer')?.before(bar);
  render();
  onParent(receive);
  toParent({ type: 'ready' });
}
