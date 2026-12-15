/** The main composer's behaviour: a "/" command runs in the GUI or goes to Claude, the queue, mode cycling and the chip menus. */
import { createComposer } from './composer.js';
import { activeSession, getCommands } from './state.js';
import { findCommand, parseSlash } from './command-catalog.js';
import { createChipMenus } from './chip-menus.js';
import { warmUp } from './warm-up.js';
import { toast } from './ui.js';
import { bangCommand, runBang } from './terminal/shell-command.js';
import { createShellNote } from './terminal/shell-note.js';
import { enableRewind } from './rewind/rewind-menu.js';
import { enableRetry } from './retry/retry-button.js';
import { createTodoStrip } from './plan/todo-strip.js';
import { decorateOutgoing } from './ext/ext-bridge.js';
import { createContextWarning } from './context/context-warning.js';

/**
 * @param {HTMLElement} area the composer's container
 * @param {{actions:object, runCommand:Function}} deps actions.js and command-runner.js
 * @returns {ReturnType<typeof createComposer>} the composer, whose update also redraws the line about `!` commands
 */
export function createMainComposer(area, { actions, runCommand }) {
  const composer = createComposer(area, {
    // delivery: while Claude works, Enter corrects the running turn and Alt+Enter queues (composer.js).
    async onSubmit(text, attachments = [], { delivery } = {}) {
      if (attachments.length) return actions.send(await decorateOutgoing(text), attachments, delivery); // with attachments it is a message to Claude, never a GUI command
      const bang = bangCommand(text); // "!ls": a shell command in the session's folder, run at once even while Claude works
      if (bang !== null) return runBang(bang, { report: error => toast(error.message, 'error'), say: toast });
      const slash = parseSlash(text);
      const command = slash && findCommand(await getCommands(), slash.name);
      if (command && command.run !== 'send') { await runCommand(command, slash.args); return true; }
      return actions.send(await decorateOutgoing(text), [], delivery); // the browser extension's page context, read at this moment, if any
    },
    onStop: () => actions.stop(),
    onQueueRemove: entry => actions.removeQueued(entry),
    onQueueEdit: entry => actions.editQueued(entry),
    onQueueResume: () => actions.resumeQueue(),
    onCommand: command => runCommand(command, '', { fromMenu: true }),
    onCycleMode: () => actions.cycleMode(),
    onContext: () => actions.openPanel('usage'),
    getHistory: () => (activeSession()?.items || []).filter(item => item.kind === 'user').map(item => item.text),
    onTyping: () => warmUp(),
    ...createChipMenus({ actions, getComposer: () => composer }),
  });
  enableRewind({ restore: entries => composer.restore(entries) });
  enableRetry(document.getElementById('messages'), { actions, composer: { restore: entries => composer.restore(entries) } });
  const note = createShellNote();
  area.prepend(note.node);
  const showNote = () => note.update(activeSession(), composer.textarea.value);
  composer.textarea.addEventListener('input', showNote);
  const todos = createTodoStrip();
  area.prepend(todos.node); // below the context warning and the side question, above the prompt cards
  const warning = createContextWarning({ actions, putDraft: text => (composer.textarea.value.trim() ? composer.restore([{ text, attachments: [] }]) : composer.insert(text, { replace: true })) });
  area.prepend(warning.node);
  return { ...composer, update(args) { composer.update(args); showNote(); warning.update(activeSession()); todos.update(activeSession()); } };
}
