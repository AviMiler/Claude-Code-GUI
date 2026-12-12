/** The GUI's own config.json (port, claudePath, model, env...) edited as text. Saved values apply after the program restarts. */
import { h } from '../dom.js';
import { section, button, loading, errorBox, badge } from './kit.js';

export function renderAppConfigPanel(body, context) {
  const area = h('textarea', { class: 'code', spellcheck: false, dir: 'ltr', rows: 22 });
  const path = h('code', { class: 'file-editor-path', dir: 'ltr' });
  const box = h('div', null, loading());
  body.append(section('הגדרות התוכנה (config.json)',
    'הקובץ שמגדיר את התוכנה עצמה: port, claudePath (נתיב claude), model, defaultCwd ו-env (כתובת וטוקן של שרת המודל). שינויים נכנסים לתוקף אחרי סגירה והפעלה מחדש של התוכנה.', box));

  async function save() {
    try { JSON.parse(area.value); } catch (error) {
      // Windows paths with single backslashes are tolerated by the server, so only warn when the server refuses too
      if (!/\\/.test(area.value)) { context.toast(`JSON לא תקין: ${error.message}`, 'error'); return; }
    }
    await context.api.saveAppConfig(area.value);
    context.toast('נשמר ✓ – יש להפעיל מחדש את התוכנה כדי שהשינוי ייכנס לתוקף');
  }
  const restart = () => context.ask({ title: 'להפעיל מחדש את התוכנה?', text: 'סשנים שרצים עכשיו ייעצרו.', confirmLabel: 'הפעלה מחדש' })
    .then(yes => yes && context.api.restartApp()).catch(error => context.toast(error.message, 'error'));

  context.api.appConfig().then(file => {
    area.value = file.content;
    path.textContent = file.path;
    box.replaceChildren(h('div', { class: 'file-editor-status' }, path, file.exists ? null : badge('קובץ חדש', 'info')), area,
      h('div', { class: 'panel-toolbar', style: 'margin-top:8px' },
        button('שמירה', () => save().catch(error => context.toast(error.message, 'error')), { variant: 'primary', small: false, iconName: 'check' }),
        file.canRestart ? button('הפעלה מחדש', restart, { small: false, iconName: 'refresh' }) : null));
  }).catch(error => box.replaceChildren(errorBox(error)));
}
