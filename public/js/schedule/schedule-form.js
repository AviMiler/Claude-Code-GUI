/**
 * The form of one scheduled task (new or edited): name, instructions, project folder, schedule, permission mode with
 * its warning, model, effort, active. The server validates everything again (lib/schedule/schedule-validate.js).
 */
import { h } from '../dom.js';
import { field, select, button } from '../panels/kit.js';
import { availableModes, EFFORT_LEVELS } from '../modes.js';
import { pickFolder } from '../folder-browser.js';
import { confirmMode, confirmRisk } from '../risk.js';
import { scheduleFields } from './schedule-fields.js';
import { modeWarning } from './schedule-labels.js';

/**
 * @param {object|null} task the stored task, null for a new one
 * @param {{api:object, toast:Function, capabilities:object, folder:string, onDone:(saved:boolean)=>void}} options
 * @returns {HTMLElement}
 */
export function scheduleForm(task, { api, toast, capabilities, folder, onDone }) {
  const draft = task || { name: '', prompt: '', folder, mode: 'acceptEdits', model: '', effort: '', active: true, noPrompts: false, schedule: null }; // null: the flexible form's default
  const name = h('input', { value: draft.name, maxlength: 80, dir: 'auto', placeholder: 'למשל: סיכום שינויים יומי' });
  const prompt = h('textarea', { class: 'code markdown-editor', dir: 'auto', maxlength: 20000, placeholder: 'מה Claude יעשה בכל ריצה…' }, draft.prompt);
  const folderInput = h('input', { value: draft.folder || '', dir: 'ltr', spellcheck: false });
  const browse = button('בחירה…', async () => { const chosen = await pickFolder(folderInput.value); if (chosen) folderInput.value = chosen; }, { iconName: 'folder' });
  const modes = availableModes(capabilities?.permissionModes || []);
  const mode = select(modes.map(item => ({ value: item.value, label: item.label })), draft.mode);
  const warning = h('div', { class: 'schedule-warning', role: 'note' });
  const showWarning = () => { const text = modeWarning(mode.value); warning.hidden = !text; warning.textContent = text; warning.classList.toggle('danger', mode.value === 'bypassPermissions'); };
  mode.addEventListener('change', showWarning);
  showWarning();
  const model = h('input', { value: draft.model || '', dir: 'ltr', spellcheck: false, placeholder: 'ברירת המחדל של ה-GUI' });
  const effort = select(EFFORT_LEVELS, draft.effort || '');
  const active = h('input', { type: 'checkbox', checked: draft.active !== false });
  const viaFlag = Boolean(capabilities?.flags?.includes('--permission-prompts'));
  const viaDontAsk = !viaFlag && Boolean(capabilities?.permissionModes?.includes('dontAsk'));
  const noPrompts = h('input', { type: 'checkbox', checked: draft.noPrompts === true, disabled: !viaFlag && !viaDontAsk });
  const noPromptsHint = viaFlag
    ? 'כל פעולה שהייתה דורשת אישור נדחית אוטומטית (לא מאושרת). מצב ההרשאות עדיין מחליט על כל השאר. ההרצה לא תחכה לאדם.'
    : viaDontAsk
      ? 'בגרסת Claude Code המותקנת האפשרות הזו מעבירה את המשימה למצב "אל תשאל (דחה)" במקום מצב ההרשאות שנבחר: כל מה שאין לו כלל שמתיר אותו נדחה (למשל עריכות במצב "קבל עריכות"). ההרצה לא תחכה לאדם.'
      : 'גרסת Claude Code המותקנת לא תומכת באפשרות הזו (אין --permission-prompts ואין מצב dontAsk): ההרצה תמשיך לבקש אישור כרגיל.';
  const schedule = scheduleFields(draft.schedule, api.schedule);

  async function save(event) {
    const saveButton = event.currentTarget; // currentTarget is gone after the first await
    const body = { name: name.value, prompt: prompt.value, folder: folderInput.value.trim(), mode: mode.value, model: model.value.trim(), effort: effort.value, active: active.checked, noPrompts: noPrompts.checked, schedule: schedule.value() };
    try {
      // The same warning as switching a session to it; again when what an unattended bypass run does or where has changed.
      const changedWork = body.prompt.trim() !== draft.prompt || body.folder !== draft.folder;
      if (!task || mode.value !== draft.mode || (mode.value === 'bypassPermissions' && changedWork)) await confirmMode(mode.value);
      await confirmRisk('לשמור את התזמון הזה?', await schedule.risks(mode.value));
      saveButton.disabled = true;
      if (task) await api.schedule.update(task.id, body); else await api.schedule.create(body);
      toast('המשימה נשמרה');
      onDone(true);
    } catch (error) {
      toast(error.message, error.cancelled ? 'info' : 'error');
    } finally { saveButton.disabled = false; }
  }

  return h('div', { class: 'schedule-form' },
    field('שם', name, { wide: true }), field('הוראות', prompt, { wide: true }),
    field('תיקיית פרויקט', h('div', { class: 'schedule-folder' }, folderInput, browse), { wide: true }),
    schedule.node,
    field('מצב הרשאות', mode), warning,
    h('label', { class: 'schedule-active' }, noPrompts, 'בלי בקשות אישור (דחייה אוטומטית)'),
    h('div', { class: 'hint', dir: 'rtl' }, noPromptsHint),
    field('מודל', model), field('מאמץ', effort),
    h('label', { class: 'schedule-active' }, active, 'פעילה (רצה לפי התזמון)'),
    h('div', { class: 'panel-toolbar' }, button('שמירה', save, { variant: 'primary', iconName: 'check' }), button('ביטול', () => onDone(false))));
}
