/** The options page: the server address, the chat default and the page-to-skill rules. */
import { loadSettings, saveSettings } from './lib/settings.js';
import { DEFAULT_RULES, cleanServerUrl } from './lib/rules.js';

const body = document.getElementById('rules');
const status = document.getElementById('status');
const field = (value, label, dir) => Object.assign(document.createElement('input'), { type: 'text', value, ariaLabel: label, dir: dir || '' });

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

function readRules() {
  return [...body.rows].map(row => {
    const [label, host, match, skills, auto] = [...row.querySelectorAll('input')];
    return { label: label.value.trim(), host: host.value.trim(), match: match.value.trim(), skills: skills.value.split(',').map(name => name.trim()).filter(Boolean), auto: auto.checked };
  }).filter(rule => rule.match && rule.skills.length);
}

const settings = await loadSettings();
document.getElementById('server').value = settings.serverUrl;
document.getElementById('chat').checked = settings.chat;
settings.rules.forEach(addRow);
document.getElementById('add').addEventListener('click', () => addRow({ auto: true }));
document.getElementById('reset').addEventListener('click', () => { body.replaceChildren(); DEFAULT_RULES.forEach(addRow); });
document.getElementById('save').addEventListener('click', async () => {
  const serverUrl = cleanServerUrl(document.getElementById('server').value);
  if (!serverUrl) { status.style.color = '#b00'; status.textContent = 'כתובת השרת חייבת להיות http://127.0.0.1:PORT או http://localhost:PORT'; return; }
  await saveSettings({ serverUrl, chat: document.getElementById('chat').checked, rules: readRules() });
  status.style.color = '#060';
  status.textContent = 'נשמר';
});
