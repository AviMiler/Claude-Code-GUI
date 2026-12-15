/**
 * The GUI in the panel's frame: checks the server answers, loads its page with ?ext=1, waits for the GUI's "ready", retries
 * by itself while the server is down, and passes messages both ways, only with the server's own origin.
 */
import { cleanServerUrl } from './rules.js';

const READY_WAIT_MS = 10000; // the GUI's modules load from the local server; past this the page is not a GUI that knows the panel
const RETRY_MS = 3000;

/**
 * @param {{frame:HTMLIFrameElement, notice:HTMLElement, onMessage:(data:object)=>void}} parts notice: the element whose
 *   data-state ('down' | 'stale' | 'bad-url' | '') picks the explanation shown instead of the frame
 * @returns {{load:(serverUrl:string, chat:boolean)=>Promise<void>, post:(message:object)=>boolean, isReady:()=>boolean}}
 */
export function createGuiFrame({ frame, notice, onMessage }) {
  let origin = '';
  let ready = false;
  let timer = 0;
  let generation = 0;

  const show = state => {
    notice.dataset.state = state;
    frame.hidden = state !== '';
  };

  async function load(serverUrl, chat) {
    const run = ++generation;
    clearTimeout(timer);
    ready = false;
    origin = '';
    notice.querySelectorAll('.addr').forEach(node => { node.textContent = serverUrl; });
    const base = cleanServerUrl(serverUrl);
    if (!base) return show('bad-url');
    // An opaque answer is enough: only "is something listening" (no Origin header goes out, so the server's guard is not involved).
    const up = await fetch(`${base}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit' }).then(() => true, () => false);
    if (run !== generation) return;
    if (!up) {
      show('down');
      timer = setTimeout(() => load(serverUrl, chat), RETRY_MS);
      return;
    }
    origin = base;
    frame.src = `${base}/?ext=1&chat=${chat ? 1 : 0}`;
    show('');
    timer = setTimeout(() => { if (run === generation && !ready) show('stale'); }, READY_WAIT_MS);
  }

  window.addEventListener('message', event => {
    if (!origin || event.source !== frame.contentWindow || event.origin !== origin || event.data?.source !== 'claude-gui') return;
    if (event.data.type === 'ready') {
      ready = true; // again after the GUI reloads itself inside the frame
      clearTimeout(timer);
      show('');
    }
    onMessage(event.data);
  });

  /** Sends to the GUI only once it said it is ready (a message to a frame still loading would be lost). */
  const post = message => {
    if (!ready || !frame.contentWindow) return false;
    frame.contentWindow.postMessage({ source: 'claude-ext', ...message }, origin);
    return true;
  };

  return { load, post, isReady: () => ready };
}
