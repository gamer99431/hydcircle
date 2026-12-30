import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act, createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { AppHistoryProvider, useAppBackLayer, useAppHistoryController } from '@/lib/use-app-history';
import { FloatingNavShell, useFloatingNavHistory } from '../index';

let root;
let actions;
beforeEach(() => {
  globalThis.window = new Window({ url: 'https://example.org/' });
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body);
  actions = [];
});

afterEach(async () => {
  await act(() => root.unmount());
  window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function Overlay({ kind }) {
  useAppBackLayer({ kind, active: Boolean(kind), onClose() {} });
  return null;
}

function App({ pathname, layer }) {
  const [open, setOpen] = useState(false);
  const { controller, activeTab, navigateTab } = useAppHistoryController();
  const nav = useFloatingNavHistory(controller);
  return h(PathnameContext.Provider, { value: pathname },
    h(AppHistoryProvider, { controller: nav.controller },
      h(Overlay, { kind: layer }),
      h(FloatingNavShell, {
        activeTab,
        hasUnreadChat: true,
        hidden: nav.hidden,
        onNavigate: navigateTab,
        onRefreshHome: () => actions.push('refresh'),
        createOpen: open,
        onOpenCreate: () => setOpen(true),
        onClose: () => setOpen(false),
        onCreate: action => actions.push(action),
      })
    )
  );
}

const render = (pathname = '/', layer) => act(async () => root.render(h(App, { pathname, layer })));
const find = selector => document.querySelector(selector);
const click = selector => act(async () => find(selector).click());
const fab = '[aria-label="Create post or story"]';
const orb = '[aria-label="Expand navigation"]';
const sheet = 'dialog[open]';

async function scroll(y) {
  await act(async () => {
    window.scrollTo(0, y);
    window.dispatchEvent(new window.Event('scroll'));
    await new Promise(resolve => window.requestAnimationFrame(resolve));
  });
}

test('four tabs, accumulated direction thresholds, orb tap, and route reset', async () => {
  await render();
  expect([...document.querySelectorAll('nav [data-testid]')].map(tab => tab.getAttribute('aria-label')))
    .toEqual(['Home', 'Circles', 'Chat', 'Profile']);
  await click('[data-testid="bottom-nav-home"]');
  expect(actions).toEqual(['refresh']);
  await scroll(48);
  expect(find(orb).disabled).toBe(true);
  await scroll(60);
  expect(find(orb).disabled).toBe(false);
  expect(find(orb).className).toContain('left-0');
  expect(find(orb).className).toContain('size-[46px]');
  expect(find('nav [inert]')).not.toBeNull();
  expect(find(fab)).not.toBeNull();
  await scroll(49);
  expect(find(orb).disabled).toBe(false);
  await scroll(48);
  expect(find(orb).disabled).toBe(true);
  await scroll(71);
  expect(find(orb).disabled).toBe(true);
  await scroll(72);
  await click(orb);
  expect(find(orb).disabled).toBe(true);
  await click('[data-testid="bottom-nav-chat"]');
  expect(find('nav [aria-current]').getAttribute('aria-label')).toBe('Chat');
  await scroll(100);
  expect(find(orb).disabled).toBe(false);
  await render('/chat');
  expect(find(orb).disabled).toBe(true);
  await scroll(130);
  await scroll(0);
  expect(find(orb).disabled).toBe(true);
});

test('the inbox scrolls independently and unrelated scrollers do not collapse the bar', async () => {
  await render();
  await click('[data-testid="bottom-nav-chat"]');
  const inbox = document.createElement('div');
  inbox.className = 'cc-inbox';
  const list = inbox.appendChild(document.createElement('div'));
  document.body.appendChild(inbox);
  const scrollList = y => act(async () => {
    list.scrollTop = y;
    list.dispatchEvent(new window.Event('scroll'));
    await new Promise(resolve => window.requestAnimationFrame(resolve));
  });
  await scrollList(60);
  expect(find(orb).disabled).toBe(true);
  list.className = 'cc-tab';
  await scrollList(90);
  expect(find(orb).disabled).toBe(false);
  await scrollList(78);
  expect(find(orb).disabled).toBe(true);
  inbox.remove();
});

test('FAB opens exactly two plain action rows and each hands off once', async () => {
  await render();
  for (const [i, action] of ['post', 'story'].entries()) {
    await click(fab);
    const dialog = find(sheet);
    expect(dialog.textContent).toBe('New PostNew Story');
    expect([...dialog.querySelectorAll('button')].map(row => row.textContent))
      .toEqual(['New Post', 'New Story']);
    expect(dialog.querySelector('[aria-label*="Close"], .lucide-x, p, small')).toBeNull();
    await act(async () => dialog.querySelectorAll('button')[i].click());
    expect(find(sheet)).toBeNull();
    expect(actions[i]).toBe(action);
  }
  expect(actions).toEqual(['post', 'story']);
});

test('backdrop, Escape and native Back dismiss without invoking a creation flow', async () => {
  await render();
  await click(fab);
  await click(sheet);
  expect(find(sheet)).toBeNull();
  await click(fab);
  await act(async () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' })));
  expect(find(sheet)).toBeNull();
  await click(fab);
  await act(async () => window.dispatchEvent(new window.PopStateEvent('popstate', {
    state: { __hydIndex: 0 },
  })));
  expect(find(sheet)).toBeNull();
  expect(document.documentElement.dataset.scrollLocked).toBeUndefined();
  expect(actions).toEqual([]);
});

test('swipe cancels short drags and dismisses at 56px without activating the row', async () => {
  await render();
  await click(fab);
  const row = find(`${sheet} button`);
  async function swipe(distance) {
    await act(async () => {
      for (const [type, dy] of [['pointerdown', 0], ['pointermove', distance], ['pointerup', distance]]) {
        row.dispatchEvent(new window.PointerEvent(type, {
          bubbles: true, pointerId: 1, pointerType: 'touch', button: 0, clientY: 100 + dy,
        }));
      }
      row.dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail: 1 }));
    });
  }
  await swipe(55);
  expect(find(sheet)).not.toBeNull();
  await swipe(56);
  expect(find(sheet)).toBeNull();
  expect(actions).toEqual([]);
});

test('hidden routes suppress both controls, while the inbox keeps them', async () => {
  for (const route of ['/compose', '/auth/callback', '/login', '/signup', '/chat/42', '/messages/42']) {
    await render(route);
    expect(find('nav')).toBeNull();
    expect(find(fab)).toBeNull();
  }
  await render('/chat');
  expect(find('nav')).not.toBeNull();
  expect(find(fab)).not.toBeNull();
});

test('in-tab conversations, calls and full-screen stories hide chrome until closed', async () => {
  for (const layer of ['chat-thread', 'chat-call', 'story-viewer', 'story-creator']) {
    await render('/', layer);
    expect(find('nav')).toBeNull();
    expect(find(fab)).toBeNull();
    await render();
    expect(find('nav')).not.toBeNull();
  }
});
