/** Inline editor for one of Claude's own files (skill, agent, command, CLAUDE.md, settings). */
import { h } from '../dom.js';
import { section, button, loading, errorBox, badge } from './kit.js';
import { attachJsonAssist, formatJson } from './json-assist.js';

/**
 * @param {object} context Panel context (api, scope, toast, ask).
 * @param {{title:string, kind:string, name?:string, template?:string, json?:boolean, onSaved?:()=>void, onClose?:()=>void, allowDelete?:boolean}} options
 * @returns {HTMLElement}
 */
export function fileEditor(context, { title, kind, name, template = '', json = false, onSaved, onClose, allowDelete = false }) {
  const area = h('textarea', { class: `code${json ? '' : ' markdown-editor'}`, spellcheck: false, dir: json ? 'ltr' : 'auto' });
  const path = h('code', { class: 'file-editor-path', dir: 'ltr' });
  const status = h('div', { class: 'file-editor-status' }, path); // the Hebrew "new" badge stays outside the LTR path
  const syntax = h('div', { class: 'json-syntax-error', role: 'alert', dir: 'auto', hidden: true });
  const checkJson = json ? attachJsonAssist(area, syntax) : () => null;
  const box = h('div', null, loading());
  const wrapper = section(title, null, box);

  async function save() {
    if (json) {
      const error = checkJson();
      if (error) { context.toast(`JSON לא תקין${error.line ? ` (שורה ${error.line})` : ''}: ${error.message}`, 'error'); return; }
    }
    await context.api.writeClaudeFile(context.scope, kind, name, area.value);
    context.toast('נשמר ✓');
    onSaved?.();
  }

  async function remove() {
    if (!await context.ask({ title: `למחוק את ${name}?`, text: path.textContent, confirmLabel: 'מחיקה', danger: true })) return;
    await context.api.deleteClaudeFile(context.scope, kind, name);
    context.toast('נמחק');
    onSaved?.();
  }

  context.api.readClaudeFile(context.scope, kind, name).then(file => {
    area.value = file.exists ? file.content : template;
    checkJson();
    path.textContent = file.path;
    if (!file.exists) status.prepend(badge('קובץ חדש', 'info'));
    const run = action => () => action().catch(error => context.toast(error.message, 'error'));
    box.replaceChildren(status, area, syntax, h('div', { class: 'panel-toolbar', style: 'margin-top:8px' },
      button('שמירה', run(save), { variant: 'primary', small: false, iconName: 'check' }),
      json ? button('עיצוב (הזחה)', () => {
        const pretty = formatJson(area.value);
        if (pretty === null) { checkJson(); context.toast('אי אפשר לעצב: יש שגיאת תחביר', 'error'); return; }
        area.value = pretty; checkJson();
      }, { small: false }) : null,
      onClose ? button('סגירה', onClose, { small: false }) : null,
      allowDelete && file.exists ? button('מחיקה', run(remove), { variant: 'danger', small: false, iconName: 'trash' }) : null));
    area.focus();
  }).catch(error => box.replaceChildren(errorBox(error)));
  return wrapper;
}

/** Front matter + body for a new agent, skill or command file. */
export function markdownFile(meta, body) {
  const lines = Object.entries(meta).filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join('\n')}\n---\n\n${body.trim()}\n`;
}
