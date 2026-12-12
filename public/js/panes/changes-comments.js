/**
 * The Changes pane's comments: the open comment box (its file, line, draft and focus) and sending a session's comments
 * to Claude as one message. The pane draws; this keeps what the user typed and what is on its way.
 */
import { addComment, clearComments, commentsOf, composeMessage } from './diff-comments.js';

/**
 * @param {{send:(text:string)=>Promise<boolean>, redrawFile:(path:string)=>void, redrawFrame:()=>void, drawAll:()=>void, isShowing:(sessionId:string)=>boolean}} deps
 *   send: the normal send path (queues while Claude works); redrawFile / redrawFrame / drawAll: draw the pane again;
 *   isShowing: whether the pane still shows that session
 */
export function createChangesComments({ send, redrawFile, redrawFrame, drawAll, isShowing }) {
  let box = null; // the open comment box: { sessionId, anchor, draft, focus }
  let sendingFor = null; // the session whose comments are on their way (one send at a time)

  /** Adds the open box's text as a comment (the box leaves the screen now, not after the send). */
  function flushBox(sessionId) {
    if (box?.sessionId !== sessionId || !box.draft.trim()) return;
    const path = box.anchor.path;
    addComment(sessionId, { ...box.anchor, text: box.draft.trim() });
    box = null;
    redrawFile(path);
  }

  return {
    /** @returns {object|null} the open box when it sits on this file of this session */
    boxFor: (sessionId, path) => (box && box.sessionId === sessionId && box.anchor.path === path ? box : null),
    isSending: sessionId => sendingFor === sessionId,
    open(sessionId, anchor) {
      const previous = box?.anchor.path;
      box = { sessionId, anchor, draft: '', focus: true };
      if (previous && previous !== anchor.path) redrawFile(previous);
      redrawFile(anchor.path);
      box.focus = false; // focus once; later redraws keep focus only where it already is
    },
    setDraft(text) { if (box) box.draft = text; },
    setFocus(on) { if (box) box.focus = on; },
    close() { box = null; },
    /** Sends all the session's comments (the open box's text included) as one message. */
    async submit(sessionId) {
      if (sendingFor) return; // a held key or a double click sends once
      flushBox(sessionId);
      const comments = commentsOf(sessionId);
      if (!comments.length) return;
      sendingFor = sessionId;
      redrawFrame();
      const sent = await send(composeMessage(comments));
      sendingFor = null;
      if (sent) clearComments(sessionId);
      if (isShowing(sessionId)) drawAll();
    },
  };
}
