/**
 * Entry of the packaged program (ClaudeGUI.exe = node + this script, built by build/build-exe.js as a Node single-executable).
 * The app itself stays as plain files in `app/` and `config.json` sits beside the exe, so both stay editable.
 *  - run with a script path first (the verify Stop hook runs `"ClaudeGUI.exe" stop-hook.js ...`): behave like `node script.js`.
 *  - otherwise: point the config and data folders next to the exe, start server.js, open the browser.
 */
const path = require('path');
const fs = require('fs');
const { createRequire } = require('module');

const exeDir = path.dirname(process.execPath);
const requireFromExe = createRequire(path.join(exeDir, 'app', 'launcher-anchor.js'));

// In a single-executable app argv is [exe, exe?, ...user args]; find the first real argument.
const userArgs = process.argv.slice(1).filter((arg, index) => !(index === 0 && path.resolve(arg) === path.resolve(process.execPath)));
const script = userArgs[0];
if (script && /\.[cm]?js$/i.test(script) && fs.existsSync(script)) {
  process.argv = [process.execPath, path.resolve(script), ...userArgs.slice(1)];
  requireFromExe(path.resolve(script));
} else {
  process.env.CLAUDE_GUI_CONFIG ||= path.join(exeDir, 'config.json');
  process.env.CLAUDE_GUI_DATA ||= path.join(exeDir, 'data');
  process.chdir(exeDir);
  const { loadConfig } = requireFromExe('./lib/config');
  const { port } = loadConfig();
  requireFromExe('./server.js');
  if (process.platform === 'win32' && !process.env.CLAUDE_GUI_NO_BROWSER) {
    setTimeout(() => {
      require('child_process').spawn('cmd', ['/c', 'start', '""', `http://127.0.0.1:${port}`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    }, 800);
  }
}
