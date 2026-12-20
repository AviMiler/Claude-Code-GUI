/** What the "הצגת תמלול" modal draws: the file's items (server, lib/transcripts/subagent-transcript.js), or what the browser holds when the CLI has no file yet (pure, no DOM; items have no per-call times, so no durations). */

/**
 * @param {object[]} items the session's items (may be empty or not loaded) @param {string|undefined} toolUseId the subagent's tool call
 * @returns {object[]} its items in order: its messages, tool calls, results, and those of the agents it started (items whose `parent` chain ends at toolUseId)
 */
export function transcriptItems(items, toolUseId) {
  if (!toolUseId || !items?.length) return [];
  const inside = new Set([toolUseId]); // the agent's own tool call and the tool calls inside it (a nested agent's parent is one of them)
  const picked = [];
  for (const item of items) {
    if (!item.parent || !inside.has(item.parent)) continue;
    if (item.kind === 'tool') inside.add(item.id);
    picked.push(item);
  }
  return picked;
}

const FALLBACK_NOTICE = {
  failed: 'לא ניתן לקרוא את הקובץ של ה-CLI (ייתכן שהשרת רץ בגרסה ישנה: יש להפעיל אותו מחדש). מוצגות רק הפעולות שהדפדפן קיבל, בלי הודעות הטקסט וההנמקה.',
  missing: 'ה-CLI עדיין לא כתב קובץ לסוכן הזה. מוצגות רק הפעולות שהדפדפן קיבל, בלי הודעות הטקסט וההנמקה.',
};

/**
 * The live fallback: a notice saying the conversation is partial, the agent's prompt (the task's) as its first message, then the items the browser holds.
 * @param {object[]} items the session's items @param {{toolUseId?:string, prompt?:string}} task
 * @param {'failed'|'missing'} [reason] why the CLI's file was not used @returns {object[]}
 */
export function liveTranscript(items, task, reason = 'missing') {
  const picked = transcriptItems(items, task.toolUseId);
  const prompt = task.prompt && picked.length ? [{ kind: 'user', text: task.prompt, parent: task.toolUseId }] : [];
  return [{ kind: 'notice', level: 'warning', text: FALLBACK_NOTICE[reason] }, ...prompt, ...picked];
}

/** @returns {{tools:number, texts:number, failed:number}} counts for the dialog title */
export function transcriptCounts(picked) {
  const tools = picked.filter(item => item.kind === 'tool').length;
  return { tools, texts: picked.filter(item => item.kind === 'text').length, failed: picked.filter(item => item.kind === 'tool-result' && item.isError).length };
}
