/**
 * Control of a running CLI process from outside: interrupting its turn, control requests, and applying changed settings
 * (live where the protocol allows, otherwise by a restart when idle). Part of session-runtime.js, which passes in its state.
 */
const { RESTART_KEYS } = require('./session-setting-keys');

const INTERRUPT_GRACE_MS = 6000;

/**
 * @param {{live:(sessionId:string)=>object|null, ensure:(session:object, config:object)=>Promise<object>, retire:(runtime:object)=>void, scheduleIdle:(runtime:object)=>void, permissions:{cancelAll:(runtime:object)=>void}}} deps
 *   live: the running runtime of a session or null; ensure: starts the process when needed; retire: closes it;
 *   scheduleIdle: arms the idle timer; permissions: the pending prompts (runtime-permissions.js)
 * @returns {{interrupt:Function, control:Function, requestIfLive:Function, applySettings:Function}}
 */
function createControl({ live, ensure, retire, scheduleIdle, permissions }) {
  /** Interrupts the running turn; kills the process if it does not stop in time. */
  async function interrupt(sessionId) {
    const runtime = live(sessionId);
    if (!runtime || !runtime.turnActive) return false;
    permissions.cancelAll(runtime);
    runtime.interruptTimer = setTimeout(() => runtime.turnActive && runtime.proc.kill(), INTERRUPT_GRACE_MS);
    await runtime.proc.request('interrupt', {}, INTERRUPT_GRACE_MS).catch(() => runtime.proc.kill());
    return true;
  }

  /** Sends a control request, starting the process when needed. */
  async function control(session, config, subtype, payload = {}, timeoutMs) {
    const runtime = await ensure(session, config);
    try {
      return await runtime.proc.request(subtype, payload, timeoutMs);
    } finally {
      scheduleIdle(runtime);
    }
  }

  /** A control request to a process that already runs; none is started for it. @returns {Promise|null} null when none runs */
  function requestIfLive(sessionId, subtype, payload = {}) {
    return live(sessionId)?.proc.request(subtype, payload) || null;
  }

  /** Applies changed session settings: live where the protocol allows it, otherwise by a restart when idle. */
  async function applySettings(session, patch, config) {
    const runtime = live(session.id);
    if (!runtime) return;
    const restartLater = () => { runtime.needsRestart = true; };
    if ('mode' in patch) await runtime.proc.request('set_permission_mode', { mode: patch.mode }).catch(restartLater);
    if ('model' in patch) {
      await runtime.proc.request('set_model', { model: session.model || config.model || 'default' }).catch(restartLater);
    }
    if (RESTART_KEYS.some(key => key in patch)) restartLater();
    if (runtime.needsRestart && !runtime.turnActive && !runtime.pending.size) retire(runtime);
  }

  return { interrupt, control, requestIfLive, applySettings };
}

module.exports = { createControl };
