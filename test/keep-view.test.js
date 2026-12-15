// Unit test for public/js/transcript/keep-view.js with a tiny fake DOM: a redraw keeps open rows and the scroll place.
const test = require('node:test');
const assert = require('node:assert/strict');

const row = (top, dataset, open = false) => ({
  dataset, open, getBoundingClientRect: () => ({ top, bottom: top + 50 }), querySelector: () => null,
});
function world(nodes, scroller) {
  const messages = { querySelectorAll: selector => (selector === 'details' ? nodes.filter(n => 'open' in n && n.isDetails) : nodes.filter(n => n.dataset.itemIndex !== undefined)) };
  return { messages, scroller };
}
const scrollerOf = (scrollTop, scrollHeight = 2000) => ({ scrollTop, scrollHeight, clientHeight: 500, getBoundingClientRect: () => ({ top: 0 }) });

test('pinned to the end stays pinned; open state returns to the redrawn row', async () => {
  const { captureView } = await import('../public/js/transcript/keep-view.js');
  const nodes = [{ ...row(0, { itemIndex: '1', toolId: 'x' }, true), isDetails: true }];
  const scroller = scrollerOf(1450);
  const messages = world(nodes, scroller).messages;
  const restore = captureView(scroller, messages);
  nodes[0].open = false; // the redraw closed it
  scroller.scrollTop = 0;
  restore();
  assert.equal(nodes[0].open, true);
  assert.equal(scroller.scrollTop, scroller.scrollHeight);
});

test('scrolled up: the anchor item returns to the same place on screen', async () => {
  const { captureView } = await import('../public/js/transcript/keep-view.js');
  let top = 40; // the anchor item sits 40px below the scroller top
  const anchor = { dataset: { itemIndex: '7' }, getBoundingClientRect: () => ({ top, bottom: top + 50 }) };
  const scroller = scrollerOf(300);
  const messages = { querySelectorAll: s => (s === 'details' ? [] : [anchor]) };
  const restore = captureView(scroller, messages);
  top = 140; // the redraw put it 100px lower
  scroller.scrollTop = 0;
  restore();
  assert.equal(scroller.scrollTop, 100);
});
