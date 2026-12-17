/** JSON + SSE API consumed by public/. Routes are a flat table: [method, pattern, handler]. */
const service = require('./session-service');
const archive = require('./session-archive');
const sideQuestions = require('./side-questions');
const { addClient } = require('./event-hub');
const { getCapabilities } = require('./cli-capabilities');
const { httpError, sendJson, readJson, hasGuiHeader } = require('./http-utils');
const { TOOL_ROUTES } = require('./api-routes-tools');
const { TERMINAL_ROUTES } = require('./terminal/terminal-routes');
const { FILES_ROUTES } = require('./files/files-routes');
const { HUNK_ROUTES } = require('./git/hunk-routes');
const { COMMIT_ROUTES } = require('./git/commit-routes');
const { MERGE_ROUTES } = require('./git/merge-routes');
const { WORKTREE_ROUTES } = require('./git/worktree-routes');
const { REWIND_ROUTES } = require('./rewind/rewind-routes'); const { VERIFY_ROUTES } = require('./verify/verify-routes');
const { HOOKS_ROUTES } = require('./hooks/hooks-routes');
const { GROUP_ROUTES } = require('./sidebar-groups/groups-routes'); const { groups: sidebarGroups } = require('./sidebar-groups');
const { SYNC_ROUTES } = require('./sync/sync-routes'); const { SCHEDULE_ROUTES } = require('./schedule/schedule-routes');
const { KEEP_AWAKE_ROUTES } = require('./keep-awake/keep-awake-routes');
const { RECENT_FOLDERS_ROUTES } = require('./recent-folders');
const { APP_CONFIG_ROUTES } = require('./app-config/app-config-routes');
const { DEV_SERVER_ROUTES } = require('./preview/dev-server-routes');
const { isClientId } = require('./sync/subscriptions');
const { serveImage } = require('./images');
const { serveUpload } = require('./uploads');
const { isPreviewPath, isFramedApiRequest, servePreview } = require('./preview/preview-routes');

const ID = '([\\w-]+)';
const route = (method, pattern, handler) => ({ method, pattern: new RegExp(`^${pattern}$`), handler });

const SESSION_ROUTES = [
  // Metadata only: a session's items are fetched when it is opened (sync/sync-routes.js).
  route('GET', '/api/state', async ({ config }) => ({
    sessions: service.listSessions(), sidebarGroups: sidebarGroups.list(),
    config: { defaultCwd: config.defaultCwd, claudePath: config.claudePath, model: config.model, stallSeconds: config.stallSeconds },
    capabilities: await getCapabilities(config),
  })),
  route('POST', '/api/warm', async ({ config, body }) => { service.warm(await body(), config); return [202, { ok: true }]; }),
  route('POST', '/api/sessions', async ({ config, body }) => [201, await service.startSession(await body(), config)]),
  route('PATCH', `/api/sessions/${ID}`, async ({ config, body, params }) => service.updateSession(params[0], await body(), config)),
  // ?worktree=remove: also remove the session's worktree folder (its branch stays).
  route('DELETE', `/api/sessions/${ID}`, async ({ params, query }) =>
    ({ ok: true, ...await service.deleteSession(params[0], { removeWorktree: query.worktree === 'remove' }) })),
  route('POST', `/api/sessions/${ID}/messages`, async ({ config, body, params }) => {
    const { text, images, files, delivery } = await body();
    await archive.restoreForMessage(params[0]);
    return [202, { ok: true, ...await service.sendMessage(params[0], text, config, images, files, { delivery }) }];
  }),
  route('POST', `/api/sessions/${ID}/stop`, ({ params }) => service.stopSession(params[0])),
  route('DELETE', `/api/sessions/${ID}/queue/${ID}`, ({ params }) => { service.removeQueued(params[0], params[1]); return { ok: true }; }),
  route('POST', `/api/sessions/${ID}/queue/resume`, async ({ config, params }) => {
    await archive.restoreForMessage(params[0]); // "send the next" on an archived session restores it first, like sending
    service.resumeQueue(params[0], config);
    return { ok: true };
  }),
  route('POST', `/api/sessions/${ID}/archive`, ({ params }) => archive.archiveSession(params[0])),
  route('POST', `/api/sessions/${ID}/unarchive`, ({ params }) => archive.unarchiveSession(params[0])),
  route('POST', `/api/sessions/${ID}/clear`, ({ params }) => { service.clearConversation(params[0]); return { ok: true }; }),
  route('POST', `/api/sessions/${ID}/fork`, ({ config, params }) => [201, service.forkSession(params[0], config)]),
  route('POST', `/api/sessions/${ID}/side-question`, async ({ config, body, params }) => sideQuestions.ask(params[0], await body(), config)),
  route('POST', `/api/sessions/${ID}/permissions/([\\w.:-]+)`, async ({ body, params }) =>
    service.answerPermission(params[0], params[1], await body())),
];

const ROUTES = [...SESSION_ROUTES, ...SYNC_ROUTES, ...TERMINAL_ROUTES, ...FILES_ROUTES, ...HUNK_ROUTES, ...COMMIT_ROUTES, ...MERGE_ROUTES, ...WORKTREE_ROUTES, ...REWIND_ROUTES, ...VERIFY_ROUTES, ...HOOKS_ROUTES, ...SCHEDULE_ROUTES, ...KEEP_AWAKE_ROUTES, ...APP_CONFIG_ROUTES, ...RECENT_FOLDERS_ROUTES, ...DEV_SERVER_ROUTES, ...GROUP_ROUTES, ...TOOL_ROUTES];

/**
 * Routes one /api/* request. Throws httpError for client mistakes (handled by server.js).
 * @param {import('http').IncomingMessage} request
 * @param {import('http').ServerResponse} response
 * @param {object} config
 */
async function handleApi(request, response, config) {
  const url = new URL(request.url, 'http://localhost');
  if (isPreviewPath(url.pathname)) return servePreview(request, response, url.pathname); // raw bytes, sandbox CSP on every answer
  if (isFramedApiRequest(request, url.pathname)) throw httpError(403, 'נתיב API לא נטען בתוך מסגרת');
  // The only requests without the GUI's header: the event stream (EventSource cannot set headers; no side effects, Origin-guarded)
  // and stored images / uploaded files, which the page shows in <img>, links and tabs (read-only bytes of an unguessable id).
  if (request.method === 'GET' && url.pathname === '/api/events') {
    const client = url.searchParams.get('client'); // the tab's id, for its subscription (sync/subscriptions.js)
    return addClient(response, request.headers['last-event-id'], isClientId(client) ? client : null);
  }
  const image = request.method === 'GET' && url.pathname.match(/^\/api\/images\/([^/]+)$/);
  if (image) return serveImage(response, image[1]); // raw bytes, not JSON
  const upload = request.method === 'GET' && url.pathname.match(/^\/api\/uploads\/([^/]+)\/([^/]+)$/);
  if (upload) return serveUpload(response, upload[1], decodeURIComponent(upload[2]));
  if (!hasGuiHeader(request)) throw httpError(403, 'בקשת API חייבת להישלח מהממשק (חסרה הכותרת X-Claude-Gui)');
  const candidates = ROUTES.filter(entry => entry.pattern.test(url.pathname));
  // After an update, public/ is new at once but routes load only at startup: say so instead of a bare 404.
  if (!candidates.length) throw httpError(404, `נתיב API לא קיים: ${url.pathname}. אם הקוד עודכן – צריך להפעיל מחדש את השרת (node server.js).`);
  const matched = candidates.find(entry => entry.method === request.method);
  if (!matched) throw httpError(405, 'שיטה לא נתמכת');
  const params = url.pathname.match(matched.pattern).slice(1);
  const query = Object.fromEntries(url.searchParams);
  const result = await matched.handler({ config, params, query, body: () => readJson(request), headers: request.headers });
  // A handler returns either the body, or [status, body] to choose the status code.
  const withStatus = Array.isArray(result) && result.length === 2 && typeof result[0] === 'number';
  const [status, payload] = withStatus ? result : [200, result];
  sendJson(response, status, payload);
}

module.exports = { handleApi };
