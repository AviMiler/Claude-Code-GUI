/** The extension's settings (chrome.storage.local): the GUI server address, whether a new session is a chat without a project, the skill rules. */
import { DEFAULT_RULES } from './rules.js';

export const DEFAULTS = { serverUrl: 'http://127.0.0.1:3737', chat: true, rules: DEFAULT_RULES };

/**
 * Pure: stored values of the wrong type fall back to the defaults (an older or hand-edited storage never breaks the panel).
 * @param {object} stored @returns {{serverUrl:string, chat:boolean, rules:object[]}}
 */
export function normalizeSettings(stored) {
  return {
    serverUrl: typeof stored?.serverUrl === 'string' ? stored.serverUrl : DEFAULTS.serverUrl,
    chat: typeof stored?.chat === 'boolean' ? stored.chat : DEFAULTS.chat,
    rules: Array.isArray(stored?.rules) ? stored.rules.filter(rule => rule && typeof rule === 'object') : DEFAULTS.rules,
  };
}

/** @returns {Promise<{serverUrl:string, chat:boolean, rules:object[]}>} */
export async function loadSettings() {
  return normalizeSettings(await chrome.storage.local.get(Object.keys(DEFAULTS)));
}

/** @param {{serverUrl:string, chat:boolean, rules:object[]}} settings @returns {Promise<void>} */
export const saveSettings = settings => chrome.storage.local.set(settings);
