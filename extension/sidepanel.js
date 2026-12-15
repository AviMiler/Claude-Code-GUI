/**
 * The side panel: frames the GUI (the server's page opened with ?ext=1) and tells it which page the user is on.
 *
 * ARCHITECTURE
 * sidepanel.js       — entry: wires the frame, the page watch, the right-click asks and the settings
 * lib/gui-frame.js   — the GUI in the frame: server check, ready wait, retry, postMessage with the server's origin only
 * lib/page-watch.js  — the active page of THIS window: light reading on tab events and every 2 s, full reading on request
 * lib/page-reader.js — the in-page reading (chrome.scripting)
 * lib/rules.js, lib/settings.js — the skill rules and the stored settings
 * background.js      — the toolbar button and the right-click menu (leaves the ask in storage.session for one window)
 *
 * DATA FLOW: tab events / poll -> page-watch -> 'context' -> the GUI's bar; the GUI's 'read' (when a message is sent) ->
 *            full reading -> 'page'; right-click -> background -> storage.session 'ask' -> this window's panel -> 'ask'
 */
import { loadSettings } from './lib/settings.js';
import { skillsForUrl } from './lib/rules.js';
import { createGuiFrame } from './lib/gui-frame.js';
import { createPageWatch } from './lib/page-watch.js';

const ASK_MAX_AGE_MS = 2 * 60 * 1000; // an ask left by a click whose panel never got the GUI is not inserted much later

const { id: windowId } = await chrome.windows.getCurrent(); // the window this panel belongs to
let settings = await loadSettings();
const withSkills = page => page && { ...page, skills: skillsForUrl(settings.rules, page.url) };

const gui = createGuiFrame({ frame: document.getElementById('gui'), notice: document.getElementById('notice'), onMessage });
const watch = createPageWatch({ windowId, onPage: page => gui.post({ type: 'context', context: withSkills(page) }) });

function onMessage(data) {
  if (data.type === 'ready') watch.check(true).then(takeAsk);
  else if (data.type === 'refresh') watch.check(true);
  else if (data.type === 'read' && typeof data.id === 'string') {
    watch.read({ withText: data.text === true })
      .then(page => gui.post({ type: 'page', id: data.id, page: withSkills(page) }), () => gui.post({ type: 'page', id: data.id, page: null }));
  }
}

/** The right-click question for THIS window (the background writes one ask; another window's panel leaves it alone). */
async function takeAsk() {
  if (!gui.isReady()) return; // taken again when the GUI says "ready"
  const { ask } = await chrome.storage.session.get('ask');
  if (!ask || ask.windowId !== windowId) return;
  await chrome.storage.session.remove('ask');
  if (!(Date.now() - ask.at < ASK_MAX_AGE_MS) || typeof ask.text !== 'string') return;
  watch.pin(ask.selection || '', ask.url || '');
  await watch.check(true);
  gui.post({ type: 'ask', text: ask.text });
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'session' && changes.ask?.newValue) takeAsk();
  if (area !== 'local') return;
  const before = settings;
  settings = await loadSettings();
  if (settings.serverUrl !== before.serverUrl || settings.chat !== before.chat) gui.load(settings.serverUrl, settings.chat); // reloads the GUI
  else watch.check(true); // only the rules changed: the skills of the open page again, without losing what is typed
});
document.getElementById('retry').addEventListener('click', () => gui.load(settings.serverUrl, settings.chat));
document.getElementById('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
gui.load(settings.serverUrl, settings.chat);
