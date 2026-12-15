/** The options page: the server address, the chat default and the page-to-skill rules (checked before saving). */
import { loadSettings, saveSettings } from './lib/settings.js';
import { DEFAULT_RULES, cleanServerUrl, ruleProblem } from './lib/rules.js';

const body = document.getElementById('rules');
const status = document.getElementById('status');
const field = (value, label, dir) => Object.assign(document.createElement('input'), { type: 'text', value, ariaLabel: label, dir: dir || '' });
const say = (text, ok) => { status.style.color = ok ? '#060' : '#b00'; status.textContent = text; };

function addRow(rule) {
  const row = document.createElement('tr');
  const auto = Object.assign(document.createElement('input'), { type: 'checkbox', checked: rule.auto !== false, ariaLabel: 'אוטומטי' });
  const remove = Object.assign(document.createElement('button'), { textContent: '✕', title: 'מחיקת הכלל', type: 'button' });
  remove.addEventListener('click', () => row.remove());
  const cells = [field(rule.label || '', 'שם'), field(rule.host || '', 'שרת', 'ltr'), field(rule.match || '', 'חלק מהכתובת', 'ltr'), field((rule.skills || []).join(', '), 'סקילים', 'ltr'), auto, remove];
  for (const control of cells) {
    const cell = document.createElement('td');
    cell.append(control);
    row.append(cell);
  }
  body.append(row);
}

/** @returns {{rules:object[], problem:string}} the filled rows (an all-empty row is dropped) and the first row that cannot be saved */
function readRules() {
  const rules = [];
  let problem = '';
  [...body.rows].forEach((row, index) => {
    const [label, host, match, skills, auto] = [...row.querySelectorAll('input')];
    const rule = { label: label.value.trim(), host: host.value.trim(), match: match.value.trim(), skills: skills.value.split(',').map(name => name.trim()).filter(Boolean), auto: auto.checked };
    row.style.background = '';
    if (!rule.label && !rule.host && !rule.match && !rule.skills.length) return;
    const wrong = ruleProblem(rule);
    if (wrong && !problem) { problem = `שורה ${index + 1}: ${wrong}`; row.style.background = '#fdd'; }
    rules.push(rule);
  });
  return { rules, problem };
}

const settings = await loadSettings();
document.getElementById('server').value = settings.serverUrl;
document.getElementById('chat').checked = settings.chat;
settings.rules.forEach(addRow);
document.getElementById('add').addEventListener('click', () => addRow({ auto: true }));
document.getElementById('reset').addEventListener('click', () => { body.replaceChildren(); DEFAULT_RULES.forEach(addRow); say('כללי ברירת המחדל הוחזרו; לחץ "שמירה" כדי לשמור', true); });
document.getElementById('save').addEventListener('click', async () => {
  const serverUrl = cleanServerUrl(document.getElementById('server').value);
  if (!serverUrl) return say('כתובת השרת חייבת להיות http://127.0.0.1:PORT או http://localhost:PORT', false);
  const { rules, problem } = readRules();
  if (problem) return say(`לא נשמר. ${problem}`, false);
  await saveSettings({ serverUrl, chat: document.getElementById('chat').checked, rules });
  document.getElementById('server').value = serverUrl;
  say('נשמר', true);
});
