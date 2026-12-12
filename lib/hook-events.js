/**
 * Hook runs as the CLI reports them with `--include-hook-events` (`system/hook_started` and `system/hook_response`).
 * Part of the CLI event format (event-translator.js calls readHookItem). Verified on 2.1.314: hook_response carries
 * hook_id, hook_name ("PreToolUse:Read"), hook_event, output / stdout / stderr, exit_code and outcome; there is no
 * duration, so the GUI times it from hook_started (noteHookStart / withHookDuration, called by runtime-events.js).
 */

const MAX_OUTPUT_CHARS = 2000; // kept in sessions.json with the item, so cut on the server
const started = new Map(); // hook_id -> Date.now() at hook_started (a few at most; bounded below)
const MAX_OPEN = 200;

/** @returns {{kind:'hook', hookId:string, name:string, event:string, outcome:string, exitCode:number|null, output:string}|null} */
function readHookItem(event) {
  if (event.type !== 'system' || event.subtype !== 'hook_response') return null;
  const output = String(event.output || [event.stdout, event.stderr].filter(Boolean).join('\n')).trim();
  return {
    kind: 'hook', hookId: event.hook_id, name: event.hook_name || event.hook_event || 'hook', event: event.hook_event || '',
    outcome: event.outcome || (event.exit_code ? 'error' : 'success'), exitCode: event.exit_code ?? null,
    output: output.length > MAX_OUTPUT_CHARS ? `${output.slice(0, MAX_OUTPUT_CHARS)}\n… (קוצר)` : output,
  };
}

/** Remembers when a hook started (the CLI reports no duration). */
function noteHookStart(event) {
  if (event.type !== 'system' || event.subtype !== 'hook_started' || !event.hook_id) return;
  if (started.size >= MAX_OPEN) started.delete(started.keys().next().value);
  started.set(event.hook_id, Date.now());
}

/** Adds `durationMs` to a hook item whose start was seen. */
function withHookDuration(item) {
  if (item.kind !== 'hook' || !started.has(item.hookId)) return item;
  const durationMs = Date.now() - started.get(item.hookId);
  started.delete(item.hookId);
  return { ...item, durationMs };
}

/**
 * Not shown: a Stop hook that finished silently and fine (the GUI's own auto-verify hook is one of them and cannot be
 * told apart: the event has no command), and the Stop hook the GUI's verify check blocked on purpose (exit 2; the GUI
 * shows its own notice, the same rule as the CLI's "Stop hook error" notice in session-events.js).
 * @param {object} item @param {number} verifyFailures failed automatic checks in the current turn
 */
function isHiddenHook(item, verifyFailures) {
  if (item.kind !== 'hook' || item.event !== 'Stop') return false;
  if (item.exitCode === 2 && verifyFailures > 0) return true;
  return item.outcome === 'success' && !item.output;
}

module.exports = { readHookItem, noteHookStart, withHookDuration, isHiddenHook, MAX_OUTPUT_CHARS };
