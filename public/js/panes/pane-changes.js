/**
 * Changes pane (Claude Code Desktop's diff view): the session folder's uncommitted changes file by file; a "+" beside a
 * line number adds a comment, and Ctrl+Enter sends all comments to Claude as one message.
 */
import { h } from '../dom.js';
import { parseDiff } from './diff-parse.js';
import { renderDiffFile, renderUnplacedComments } from './diff-view.js';
import { changesToolbar, changesNotes, changesFooter, layoutToggle } from './changes-chrome.js';
import { createDiffLayout } from './diff-layout.js';
import { commentsOf, addComment, removeComment, clearComments } from './diff-comments.js';
import { createSessionFetch } from './session-fetch.js';
import { notRepoText } from './pane-details.js';
import { joinPath } from '../context-menu/paths.js';
import { branchToggle, editActions, loadDiff, emptyText, commitBoxFor } from './branch-mode.js';
import { createCommitBox } from './commit-box.js';
import { createMergeBox } from './merge-box.js';
import { createChangesComments } from './changes-comments.js';

/**
 * @param {{send:(text:string)=>Promise<boolean>, rerender:()=>void}} deps send: the normal send path (queues while
 *   Claude works); rerender: draws the panes again
 * @returns {import('./pane-host.js').PaneDefinition}
 */
export function createChangesPane({ send, rerender }) {
  const diffs = createSessionFetch(id => loadDiff(id).then(result => ({ ...result, files: parseDiff(result.diff || '') })),
    error => ({ error: error.message, files: [] }));
  const commitBox = createCommitBox({ rerender });
  const mergeBox = createMergeBox({ rerender });
  const collapsed = new Set(); // "session|path"
  const fileNodes = new Map(); // path -> its <section> on screen
  let body = null;
  let session = null;
  let shown = { id: null, key: null }; // what is drawn: a refetch with the same content draws nothing
  let data = null;
  let frame = { toolbar: null, unplaced: null, footer: null };
  const layout = createDiffLayout(() => { if (body && data && !data.error && data.isRepo) drawAll(); }); // unified / side by side
  const composer = createChangesComments({ send, redrawFile, redrawFrame, drawAll, isShowing: id => session.id === id }); // the open comment box, sending (changes-comments.js)

  const commentsHere = () => commentsOf(session.id);
  const keepFocus = () => body.focus({ preventScroll: true }); // Ctrl+Enter reaches the pane only while it has focus
  const fileFor = path => data.files.find(file => file.path === path);

  function fileNode(file) {
    const key = `${session.id}|${file.path}`;
    return renderDiffFile(file, {
      comments: commentsHere().filter(comment => comment.path === file.path), box: composer.boxFor(session.id, file.path), collapsed: collapsed.has(key), split: layout.isSplit(),
      fullPath: joinPath(data.root, file.path), // the diff's paths are from the repository's top (the file menu needs them whole)
      onToggle: () => { if (!collapsed.delete(key)) collapsed.add(key); redrawFile(file.path); keepFocus(); },
      onComment: anchor => composer.open(session.id, anchor),
      onInput: text => composer.setDraft(text),
      onAdd: comment => { addComment(session.id, comment); composer.close(); redrawFile(file.path); keepFocus(); },
      onCancel: () => { composer.close(); redrawFile(file.path); keepFocus(); },
      onRemove: id => { removeComment(session.id, id); redrawFile(file.path); keepFocus(); },
      ...editActions(data, session.id, file, rerender),
    });
  }

  /** Draws one file again (and the frame's counts), not the whole pane: big diffs stay fast. */
  function redrawFile(path) {
    const file = fileFor(path);
    if (file && fileNodes.has(path)) {
      const node = fileNode(file);
      fileNodes.get(path).replaceWith(node);
      fileNodes.set(path, node);
    }
    redrawFrame();
  }

  function redrawFrame() {
    const paths = new Set(data.files.map(file => file.path));
    const next = {
      toolbar: changesToolbar(data, commentsHere().length, () => { commitBox.reload(session); diffs.get(session, rerender, true); },
        branchToggle(session.id, data, () => diffs.get(session, rerender, true)), layoutToggle(layout)),
      unplaced: renderUnplacedComments(commentsHere().filter(comment => !paths.has(comment.path)), 'הערות על קבצים שכבר אינם בשינויים:', id => {
        removeComment(session.id, id);
        redrawFrame();
        keepFocus();
      }) || h('div', { hidden: true }),
      footer: changesFooter(commentsHere().length, {
        onClear: () => { clearComments(session.id); drawAll(); keepFocus(); }, onSend: submit, sending: composer.isSending(session.id) }),
    };
    for (const part of Object.keys(next)) { frame[part]?.replaceWith(next[part]); }
    frame = next;
  }

  function drawAll() {
    fileNodes.clear();
    const message = text => body.replaceChildren(h('p', { class: 'detail-muted' }, text));
    if (!data) return message('טוען…');
    if (data.error) return body.replaceChildren(h('div', { class: 'error-box' }, data.error));
    if (!data.isRepo) return message(notRepoText(data));
    frame = { toolbar: h('div'), unplaced: h('div'), footer: h('div') };
    const files = data.files.map(file => { const node = fileNode(file); fileNodes.set(file.path, node); return node; });
    body.replaceChildren(frame.toolbar, ...changesNotes(data), frame.unplaced,
      files.length ? h('div', { class: 'diff-files' }, files) : h('p', { class: 'detail-muted' }, emptyText(data)),
      commitBoxFor(data, commitBox, session), mergeBox.element(session), frame.footer);
    return redrawFrame();
  }

  /** Ctrl+Enter or the footer button; the session is the one shown now (the user may switch while it is sent). */
  function submit() { return composer.submit(session.id); }

  return {
    id: 'changes', title: 'שינויים', icon: 'diff',
    render(element, current) {
      if (body !== element) {
        body = element;
        body.tabIndex = -1;
        layout.observe(body);
        // Ctrl+Enter sends the comments; on the pane, not the page: the composer has its own Ctrl+Enter.
        body.addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); submit(); } });
      }
      session = current;
      data = diffs.get(current, rerender);
      const key = data ? `${data.isRepo}|${data.error ?? ''}|${data.mode ?? ''}|${data.diff ?? ''}` : 'loading';
      commitBox.sync(current, key);
      mergeBox.sync(current, key);
      if (shown.id === current.id && shown.key === key) return;
      shown = { id: current.id, key };
      const typing = body.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA';
      const hadFocus = body.contains(document.activeElement);
      composer.setFocus(typing); // the changed diff is drawn again; a half-typed comment keeps its text and focus
      drawAll();
      composer.setFocus(false);
      if (hadFocus && !typing) keepFocus();
    },
  };
}
