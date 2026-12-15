/**
 * The welcome page's "צ'אט בלי פרויקט" switch (Claude Desktop's "no folder"): the next session answers general questions and
 * gets no project folder or worktree. The choice lives only until the page is reloaded (a reload returns to the folder choice).
 */
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { CHAT_LABEL } from './chat-session.js';

let wanted = false; // in memory on purpose: after a reload the folder choice is shown again
const TITLE = 'שיחה כללית בלי פרויקט: Claude עונה על שאלות ומשתמש בכלים כרגיל, בתיקייה פנימית של הממשק ולא בתיקייה שלך.';

/** Whether the user chose a chat without a project for the next new session (until the page is reloaded). */
export function chatWanted() {
  return wanted;
}

/** Sets the choice from code (the browser extension's panel starts in a chat, ext/ext-bridge.js). */
export function setChatWanted(on) {
  wanted = on === true;
}

/**
 * @param {(on:boolean)=>void} onChange called after the choice changed (the page re-renders)
 * @returns {HTMLElement} the switch
 */
export function createChatToggle(onChange) {
  const input = h('input', { type: 'checkbox', checked: chatWanted() });
  input.addEventListener('change', () => {
    wanted = input.checked;
    onChange(input.checked);
  });
  return h('label', { class: 'worktree-toggle chat-toggle', title: TITLE }, input, icon('message'), h('span', null, `${CHAT_LABEL} בלי פרויקט`));
}
