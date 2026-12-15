/** The side panel: frames the GUI (the server's page opened with ?ext=1) and tells it which page the user is on. */
import { loadSettings } from './lib/settings.js';
import { readTab } from './lib/page-reader.js';
import { skillsForUrl, cleanServerUrl } from './lib/rules.js';

const frame = document.getElementById('gui');
const down = document.getElementById('down');
let settings = null;
let origin = '';
let lastSignature = '';

const post = message => frame.contentWindow?.postMessage({ source: 'claude-ext', ...message }, origin);

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

/** Reads the active page and sends it to the GUI when it changed (the selection counts). */
async function sendContext(force = false) {
  if (!settings || !origin) return;
  const tab = await activeTab();
  if (!tab) return;
  const page = await readTab(tab);
  const context = { ...page, skills: skillsForUrl(settings.rules, page.url) };
  const signature = JSON.stringify(context);
  if (!force && signature === lastSignature) return;
  lastSignature = signature;
  post({ type: 'context', context });
}

async function takePendingAsk() {
  const { ask } = await chrome.storage.session.get('ask');
  if (!ask) return;
  await chrome.storage.session.remove('ask');
  await sendContext(true);
  post({ type: 'ask', text: ask });
}

async function start() {
  settings = await loadSettings();
  const base = cleanServerUrl(settings.serverUrl);
  document.getElementById('addr').textContent = settings.serverUrl;
  const reachable = base && await fetch(`${base}/`, { mode: 'no-cors' }).then(() => true, () => false) // opaque answer: only "is something listening";
  down.classList.toggle('on', !reachable);
  frame.hidden = !reachable;
  if (!reachable) return;
  origin = base;
  frame.src = `${base}/?ext=1&chat=${settings.chat ? 1 : 0}`;
}

window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || event.origin !== origin || event.data?.source !== 'claude-gui') return;
  if (event.data.type === 'ready') sendContext(true).then(takePendingAsk);
  if (event.data.type === 'refresh') sendContext(true);
});
chrome.tabs.onActivated.addListener(() => sendContext());
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (tab.active && (change.status === 'complete' || change.url)) sendContext(); });
chrome.windows.onFocusChanged.addListener(() => sendContext());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.ask) takePendingAsk();
  if (area === 'local') start();
});
setInterval(() => sendContext(), 2000); // the selection in the page has no event we can listen to from here
document.getElementById('retry').addEventListener('click', start);
document.getElementById('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
start();
