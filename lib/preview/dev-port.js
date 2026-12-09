/**
 * Ports of a dev server: is something listening on a local port (before it starts: port taken; while it starts: ready),
 * and, when the configured port is busy, which free port to use instead (autoPort) with the url and `--port` / `-p`
 * arguments that follow it.
 */
const net = require('net');

const PROBE_MS = 400;

/** @param {number} port @param {string} host @returns {Promise<boolean>} a TCP connection was accepted */
function answers(port, host) {
  return new Promise(resolve => {
    const socket = net.connect({ port, host });
    const done = result => { socket.destroy(); resolve(result); };
    socket.setTimeout(PROBE_MS, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/**
 * Localhost only: IPv4 first, then IPv6 (some dev servers bind "localhost" as ::1 only).
 * @param {number} port @returns {Promise<boolean>}
 */
async function portAnswers(port) {
  return (await answers(port, '127.0.0.1')) || answers(port, '::1');
}

const PORT_FLAGS = ['--port', '-p'];
const NUMBER = /^\d{1,5}$/;

/** @returns {string} the Hebrew error for a busy port */
const portTaken = port => `הפורט ${port} תפוס במחשב הזה. עצור את מה שרץ עליו או שנה את הפורט ב-launch.json.`;

/** @returns {Promise<number>} a free port on 127.0.0.1 (the system picks it) */
const freeLocalPort = () => new Promise((resolve, reject) => {
  const probe = net.createServer().once('error', reject).listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});

/** `--port <n>`, `--port=<n>` and `-p <n>` get the new number (numbers only); a new list, the input is kept. */
const rewritePortArgs = (args, port) => args.map((arg, index) => {
  if (/^--port=\d{1,5}$/.test(arg)) return `--port=${port}`;
  return PORT_FLAGS.includes(args[index - 1]) && NUMBER.test(arg) ? String(port) : arg;
});

/** @param {string} url an origin as validated by launch-url.js @param {number} port @returns {string} the same origin on `port` */
function withUrlPort(url, port) {
  const next = new URL(url);
  next.port = String(port);
  return next.href;
}

/**
 * The port a dev server really gets: the configured one when free, else (autoPort) a free one with the url and the
 * arguments rewritten to it, else an error.
 * @param {{port:number, url:string, args:string[], autoPort:boolean}} entry a validated command entry
 * @returns {Promise<{port:number, url:string, args:string[]}|{error:string}>}
 */
async function choosePort({ port, url, args, autoPort }) {
  if (!await portAnswers(port)) return { port, url, args };
  if (!autoPort) return { error: portTaken(port) };
  const free = await freeLocalPort();
  return { port: free, url: withUrlPort(url, free), args: rewritePortArgs(args, free) };
}

module.exports = { portAnswers, portTaken, choosePort, rewritePortArgs, withUrlPort };
