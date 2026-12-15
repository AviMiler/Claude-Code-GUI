/** The extension's settings (chrome.storage.local): the GUI server address, whether a new session is a chat without a project, the skill rules. */
import { DEFAULT_RULES } from './rules.js';

export const DEFAULTS = { serverUrl: 'http://127.0.0.1:3737', chat: true, rules: DEFAULT_RULES };

export async function loadSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return { ...DEFAULTS, ...stored };
}

export const saveSettings = settings => chrome.storage.local.set(settings);
