/** The session setting keys in one place: which changes reach the runtime, and which of them need a process restart. */

const SETTING_KEYS = ['mode', 'model', 'effort', 'fallbackModel', 'thinkingOff', 'systemPrompt', 'systemPromptMode', 'agent', 'outputStyle', 'addDirs', 'toolsOnly', 'mcpOff',
  'restricted', 'bare', 'pluginDirs'];
// mode and model change live (control requests); these only take effect on a restart.
const RESTART_KEYS = ['effort', 'fallbackModel', 'thinkingOff', 'systemPrompt', 'systemPromptMode', 'agent', 'addDirs', 'outputStyle', 'toolsOnly', 'mcpOff',
  'restricted', 'bare', 'pluginDirs'];

module.exports = { SETTING_KEYS, RESTART_KEYS };
