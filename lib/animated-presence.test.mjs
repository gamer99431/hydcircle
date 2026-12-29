import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act, createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Motion } from '../components/Motion';
import { AppHistoryProvider, useAppBackLayer, useAppHistoryController } from './use-app-history';

let root;
beforeEach(() => {
  globalThis.window = new Window({ url: 'https://example.org/' });
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body);
});

afterEach(async () => {
  await act(() => root.unmount());
  window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function Sheet({ onClose }) {
  useAppBackLayer({ active: true, kind: 'test-sheet', onClose });
  return h('section', { className: 'cc-panel' }, 'Create');
}

function renderSheet(open) {
  return act(async () => root.render(h(Motion, { kind: 'sheet' }, open && h(Sheet))));
}

function holdExit() {
  const panel = document.querySelector('.cc-panel');
  const transition = Promise.withResolvers();
  panel.getAnimations = () => [{ transitionProperty: 'transform', finished: transition.promise }];
  return () => act(async () => transition.resolve());
}

test('mounts on enter, becomes inert on close, then unmounts when the panel finishes', async () => {
  await renderSheet(false);
  expect(document.body.childElementCount).toBe(0);
  await renderSheet(true);
  expect(document.querySelector('[data-motion="sheet"]:not([inert])').textContent).toBe('Create');
  const finish = holdExit();
  await renderSheet(false);
  expect(document.querySelector('[data-exit][inert]').textContent).toBe('Create');
  await finish();
  expect(document.body.childElementCount).toBe(0);
});

test('rapid reopen cancels the old exit and keeps the same panel', async () => {
  await renderSheet(true);
  const original = document.querySelector('.cc-panel');
  const finish = holdExit();
  await renderSheet(false);
  await renderSheet(true);
  await finish();
  expect(document.querySelector('.cc-panel')).toBe(original);
  expect(document.querySelector('[inert]')).toBeNull();
});

test('reduced motion with no running CSS transitions needs no timer', async () => {
  await renderSheet(true);
  document.querySelector('.cc-panel').getAnimations = () => [];
  await renderSheet(false);
  expect(document.body.childElementCount).toBe(0);
});

test('native Back releases history immediately even while the sheet is leaving', async () => {
  function App() {
    const [open, setOpen] = useState(true);
    const { controller } = useAppHistoryController();
    return h(AppHistoryProvider, { controller },
      h(Motion, { kind: 'sheet' }, open && h(Sheet, { onClose: () => setOpen(false) }))
    );
  }
  await act(() => root.render(h(App)));
  const finish = holdExit();
  expect(window.history.state.__hydIndex).toBe(1);
  await act(() => {
    window.dispatchEvent(new window.PopStateEvent('popstate', { state: { __hydIndex: 0 } }));
  });
  expect(window.history.state.hydGuard).toBe(true);
  expect(document.querySelector('[data-exit]')).not.toBeNull();
  await finish();
  expect(document.querySelector('.cc-panel')).toBeNull();
  expect(window.history.state.hydGuard).toBe(true);
});
