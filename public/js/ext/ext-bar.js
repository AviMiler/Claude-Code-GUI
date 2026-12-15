/** The page-context bar above the message box in the extension's panel: the page, what goes along (details, page text, selection), quick asks and the skills. */
import { h } from '../dom.js';
import { MAX_PAGE_CHARS } from './ext-context.js';

const check = (label, on, change, title) => {
  const input = h('input', { type: 'checkbox', checked: on });
  input.addEventListener('change', () => change(input.checked));
  return h('label', { class: 'ext-check', title }, input, label && h('span', null, label));
};

/**
 * @param {HTMLElement} bar
 * @param {{context:object|null, picks:{send:boolean, page:boolean, selection:boolean, skills:Set<string>},
 *   insert:(text:string, options?:{replace?:boolean})=>void, changed:(redraw:boolean)=>void, refresh:()=>void}} view
 *   changed: a pick changed (redraw when it shows or hides rows; send and page are remembered); refresh: read the page again
 * @returns {void}
 */
export function drawBar(bar, { context, picks, insert, changed, refresh }) {
  const again = h('button', { type: 'button', class: 'ext-quick', title: 'קריאה מחדש של העמוד', 'aria-label': 'קריאה מחדש של העמוד', onClick: refresh }, '↻');
  if (!context) {
    bar.replaceChildren(h('span', { class: 'ext-empty' }, 'עדיין לא התקבל עמוד מהתוסף.'), again);
    return;
  }
  const sel = context.selection || '';
  const ask = (label, text) => h('button', { type: 'button', class: 'ext-quick', onClick: () => insert(text, { replace: true }) }, label);
  bar.replaceChildren(...[
    h('div', { class: 'ext-row' },
      check('', picks.send, on => { picks.send = on; changed(true); }, 'לצרף את פרטי העמוד להודעה'),
      h('span', { class: 'ext-title', title: context.url, dir: 'auto' }, context.title || context.url), again),
    picks.send && context.restricted
      ? h('div', { class: 'ext-row ext-empty' }, 'הדפדפן לא מתיר לתוסף לקרוא את העמוד הזה: נשלחים רק הכתובת והכותרת.')
      : null,
    picks.send && !context.restricted && h('div', { class: 'ext-row ext-options' },
      check('טקסט העמוד', picks.page, on => { picks.page = on; changed(false); }, `מצרף את הטקסט הנראה בעמוד, כפי שהוא בזמן השליחה (עד ${MAX_PAGE_CHARS.toLocaleString('en-US')} תווים)`),
      sel && check(`בחירה (${sel.length.toLocaleString('en-US')})`, picks.selection, on => { picks.selection = on; changed(false); }, 'מצרף את הטקסט שסומן בעמוד'),
      ask('סכם', 'סכם לי את העמוד'),
      sel && ask('הסבר בחירה', 'הסבר לי את הטקסט שסימנתי')),
    picks.send && context.skills?.length ? h('div', { class: 'ext-row ext-skills' }, h('span', null, 'סקילים:'),
      ...context.skills.map(skill => check(skill.name, picks.skills.has(skill.name), on => { (on ? picks.skills.add(skill.name) : picks.skills.delete(skill.name)); changed(false); }, skill.reason || 'נטען לפי כתובת העמוד'))) : null,
  ].filter(Boolean));
}
