/** /color and the session options: extended thinking, the session's own system prompt, safe mode, and the session's color. */
import { h } from '../dom.js';
import { section, button, empty, cliOutput } from './kit.js';
import { pickFolder } from '../folder-browser.js';
import { COLORS } from '../session-color/palette.js';
import { toolLimitsSection } from '../tool-limits/tool-limits-section.js';
import { verifySection } from '../verify/verify-panel.js';
import { refreshLightRows } from '../cli-list/light-rows.js';

const checkbox = (label, checked, onChange) => {
  const box = h('input', { type: 'checkbox', checked });
  box.addEventListener('change', () => onChange(box.checked));
  return h('label', { class: 'option-check' }, box, label);
};

function promptSection(session, flags, apply, toast) {
  const lead = 'הנחיות שנוספות להנחיית המערכת של Claude Code בסשן הזה, למשל "ענה תמיד בעברית". נכנס לתוקף בהודעה הבאה (Claude Code מופעל מחדש עם השיחה הקיימת).';
  if (!flags.includes('--append-system-prompt-file')) {
    return section('הנחיית מערכת', lead, h('p', { class: 'detail-muted' }, 'הגרסה המותקנת של Claude Code לא תומכת בכך (אין --append-system-prompt-file).'));
  }
  const replace = session.systemPromptMode === 'replace';
  const area = h('textarea', { class: 'code prompt-editor', rows: 6, dir: 'auto', maxLength: 20000, placeholder: 'ההנחיות שלך…' }, session.systemPrompt || '');
  const mode = value => h('label', { class: 'option-check' }, h('input', { type: 'radio', name: 'prompt-mode', value, checked: (value === 'replace') === replace,
    disabled: value === 'replace' && !flags.includes('--system-prompt-file') }), value === 'replace' ? 'החלפה של הנחיית המערכת (מסיר גם את ההנחיות של Claude Code לכלים)' : 'הוספה להנחיית המערכת (מומלץ)');
  const modes = h('div', { class: 'option-group' }, mode('append'), mode('replace'));
  const save = patch => apply(patch).catch(error => toast(error.message, 'error'));
  return section('הנחיית מערכת', lead, area, modes,
    h('div', { class: 'panel-toolbar', style: 'margin-top:8px' },
      button('שמירה', () => save({ systemPrompt: area.value, systemPromptMode: modes.querySelector('input:checked')?.value || 'append' }), { variant: 'primary' }),
      session.systemPrompt ? button('ניקוי', () => save({ systemPrompt: '' }), { variant: 'danger' }) : null));
}

const guard = (context, action) => () => action().catch(error => { if (!error?.cancelled) context.toast(error.message, 'error'); });

/** --restricted / --bare: each only when the installed CLI lists the flag; they change on the next message (the process restarts with the conversation). */
function modeSections(session, flags, apply, toast) {
  const missing = flag => h('p', { class: 'detail-muted' }, `הגרסה המותקנת של Claude Code לא תומכת בכך (אין ${flag}).`);
  const toggle = (key, label) => checkbox(label, Boolean(session[key]), value => apply({ [key]: value }).catch(error => toast(error.message, 'error')));
  return [
    section('מצב מוגבל', 'מסיר מ-Claude את הכלים שמריצים פקודות וקוד (Bash, PowerShell ודומיהם) ואת WebFetch, מתעלם מקבצי ההגדרות של המשתמש, הפרויקט והמחשב (settings.json), מגביל את כלי הקבצים לתיקיות הסשן, ומסרב למצב "הכול מותר". נכנס לתוקף בהודעה הבאה. הבדיקה האוטומטית של ה-GUI ממשיכה לעבוד, אבל הוא לא מסיר שרתי MCP.',
      flags.includes('--restricted') ? toggle('restricted', 'מצב מוגבל') : missing('--restricted')),
    section('מצב מינימלי (bare)', 'Claude Code מתחיל בלי hooks (גם הבדיקה האוטומטית של ה-GUI לא תרוץ), בלי קובצי CLAUDE.md שנטענים לבד, בלי זיכרון אוטומטי, ובלי פלאגינים מותקנים. ההתחברות רק עם ANTHROPIC_API_KEY: התחברות רגילה לחשבון (OAuth) לא נקראת, ולכן ייתכן שהסשן לא יצליח להתחבר, בעיקר מול שרת מקומי שמשתמש ב-ANTHROPIC_AUTH_TOKEN. נכנס לתוקף בהודעה הבאה.',
      flags.includes('--bare') ? toggle('bare', 'מצב מינימלי') : missing('--bare')),
  ];
}

/** `claude purge`: a preview (--dry-run) first, then a guarded delete (risk.js asks, and lists the GUI sessions the server deletes after it succeeds). */
function purgeSection(context) {
  const input = h('input', { dir: 'ltr', value: context.folder || '', placeholder: 'תיקיית הפרויקט' });
  const output = h('div');
  const folder = () => input.value.trim();
  const preview = guard(context, async () => output.replaceChildren(cliOutput(await context.api.cli(['purge', '--dry-run', folder()], folder()))));
  const purge = guard(context, async () => {
    if (!folder()) throw new Error('בחר תיקיית פרויקט');
    const result = await context.api.cli(['purge', '--yes', folder()], folder()); // guardedApi asks first
    output.replaceChildren(cliOutput(result));
    if (result.code !== 0) return;
    const removed = result.removedSessions?.length || 0;
    const failed = result.failedSessions?.length || 0;
    context.toast(`נתוני הפרויקט נמחקו${removed ? `, ו-${removed} סשנים נמחקו מהרשימה` : ''}${failed ? `. ${failed} סשנים לא נמחקו` : ''}`, failed ? 'error' : undefined);
    refreshLightRows(); // the conversations the CLI deleted must not stay in the sidebar's CLI list
  });
  return section('מחיקת נתוני פרויקט', 'מוחק מהמחשב הזה את השיחות, המשימות והיסטוריית הקבצים ש-Claude Code שמר על פרויקט (claude purge). אי אפשר לבטל. סשנים של ה-GUI בתיקייה הזו (לא סשנים ב-worktree שלהם ולא צ\'אטים) יימחקו גם הם מהרשימה, ואלה שרצים יופסקו. אפשר רק תיקייה שה-GUI מכיר. קודם "תצוגה מקדימה", שלא מוחקת כלום.',
    h('div', { class: 'panel-toolbar' }, input, button('עיון…', async () => { const dir = await pickFolder(folder() || context.folder); if (dir) input.value = dir; }, { iconName: 'folder' }),
      button('תצוגה מקדימה', preview), button('מחיקה…', purge, { variant: 'danger' })), output);
}

export function renderSessionOptionsPanel(body, context) {
  const { session } = context;
  if (!session) { body.append(empty('אפשרויות הסשן שייכות לסשן. פתח או צור סשן כדי לשנות אותן.')); return; }
  const apply = async patch => { await context.updateSession(patch); context.rerender(); };
  const flags = context.capabilities?.flags || [];
  body.append(
    section('צבע', 'נקודת צבע ליד שם הסשן ברשימה ובכותרת. לא נשלחת ל-Claude.',
      h('div', { class: 'color-palette', role: 'group', 'aria-label': 'צבע הסשן' }, [
        h('button', { type: 'button', class: `color-choice${session.color ? '' : ' on'}`, onClick: () => apply({ color: '' }) }, 'ללא'),
        ...COLORS.map(color => h('button', { type: 'button', class: `color-choice${session.color === color.key ? ' on' : ''}`, title: color.label, 'aria-pressed': String(session.color === color.key),
          onClick: () => apply({ color: color.key }) }, h('span', { class: 'color-dot', style: `background:${color.hex}` }), color.label))])),
    section('חשיבה', 'כיבוי החשיבה המורחבת (extended thinking) בסשן הזה: Claude עונה בלי לחשוב קודם. נכנס לתוקף בהודעה הבאה. אם המודל שלך לא משתמש בחשיבה מורחבת, אין לכך השפעה.',
      checkbox('כיבוי חשיבה', Boolean(session.thinkingOff), thinkingOff => apply({ thinkingOff }).catch(error => context.toast(error.message, 'error')))),
    promptSection(session, flags, apply, context.toast), toolLimitsSection(context),
    verifySection(session, context),
    section('מצב בטוח', 'בסשן הזה תמיד אדם מאשר: אי אפשר לעבור למצב "הכול מותר" או למצב האוטומטי, והם מוסתרים מהתפריטים. זה לא מגביל את Claude בתוך המצבים האחרים, ולא את פקודות ה-! ועורך הקבצים שאתה מפעיל בעצמך.',
      checkbox('מצב בטוח', Boolean(session.safeMode), safeMode => apply({ safeMode }).catch(error => context.toast(error.message, 'error')))),
    ...modeSections(session, flags, apply, context.toast), purgeSection(context));
}
