// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import {
  AppHistoryProvider,
  useAppBackLayer,
  useAppHistoryController,
} from '@/lib/use-app-history';
import {
  FloatingNavShell,
  useFloatingNavHistory,
  useScrollCollapse,
  type ScrollCollapseOptions,
} from '../index';

let root: Root;
let actions: string[];
let happyWindow: Window;
let origWindow: unknown;
let origDocument: unknown;
let origNavigator: unknown;
let origActFlag: unknown;

beforeEach(() => {
  happyWindow = new Window({ url: 'https://example.org/' });
  origWindow = globalThis.window;
  origDocument = globalThis.document;
  origNavigator = globalThis.navigator;
  origActFlag = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;

  Object.defineProperty(globalThis, 'window', {
    value: happyWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: happyWindow.document,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: happyWindow.navigator,
    configurable: true,
    writable: true,
  });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;

  root = createRoot(
    happyWindow.document.body as unknown as HTMLElement
  );
  actions = [];
});

afterEach(async () => {
  await act(async () => root.unmount());
  Object.defineProperty(globalThis, 'window', {
    value: origWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: origDocument,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: origNavigator,
    configurable: true,
    writable: true,
  });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    origActFlag as boolean;
  happyWindow.close();
});

function Overlay({ kind }: { kind?: string }) {
  useAppBackLayer({
    kind: kind ?? 'overlay',
    active: Boolean(kind),
    onClose() {},
  });
  return null;
}

function App({ pathname, layer }: { pathname: string; layer?: string }) {
  const [open, setOpen] = useState(false);
  const { controller, activeTab, navigateTab } = useAppHistoryController();
  const nav = useFloatingNavHistory(controller);
  return h(
    PathnameContext.Provider,
    { value: pathname },
    h(AppHistoryProvider, {
      controller: nav.controller,
      children: [
        h(Overlay, { key: 'overlay', kind: layer }),
        h(FloatingNavShell, {
          key: 'nav',
          activeTab,
          hasUnreadChat: true,
          hidden: nav.hidden,
          onNavigate: navigateTab,
          onRefreshHome: () => actions.push('refresh'),
          createOpen: open,
          onOpenCreate: () => setOpen(true),
          onClose: () => setOpen(false),
          onCreate: (action) => actions.push(action),
        }),
      ],
    })
  );
}

const render = (pathname = '/', layer?: string) =>
  act(async () => root.render(h(App, { pathname, layer })));

const find = (selector: string) =>
  happyWindow.document.querySelector(selector) as HTMLElement | null;

async function click(selector: string) {
  const element = find(selector);
  if (!element) throw new Error(`Missing element for ${selector}`);
  await act(async () => {
    element.click();
  });
}

const createButton = '[aria-label="Create"]';
const orbSelector = '[aria-label="Expand navigation"]';
const sheet = 'dialog[open]';

async function scroll(y: number) {
  await act(async () => {
    happyWindow.scrollTo(0, y);
    happyWindow.dispatchEvent(
      new happyWindow.Event('scroll') as unknown as Parameters<
        typeof happyWindow.dispatchEvent
      >[0]
    );
    await new Promise<void>((resolve) => {
      happyWindow.requestAnimationFrame(() => resolve());
    });
  });
}

test('unified pill renders exact 5-column symmetry, Dark Titanium Diamond +, unread dot, and zero detached FAB', async () => {
  await render();

  const pill = find('nav .floating-nav-pill');
  expect(pill).not.toBeNull();
  expect(
    [...(pill?.querySelectorAll('button') ?? [])].map((button) =>
      button.getAttribute('aria-label')
    )
  ).toEqual(['Home', 'Circles', 'Create', 'Chat', 'Profile']);

  expect(pill?.style.display).toBe('grid');
  expect(pill?.style.gridTemplateColumns).toBe('repeat(5, minmax(0, 1fr))');
  expect(pill?.style.maxWidth).toBe('356px');
  expect(pill?.style.height).toBe('60px');
  expect(pill?.style.borderRadius).toBe('9999px');
  expect(pill?.style.backdropFilter).toBe('blur(20px) saturate(160%)');
  expect(pill?.style.backgroundColor).toContain('rgba(14, 14, 16, 0.78)');
  expect(pill?.style.border).toContain('1px solid');

  expect(pill?.style.bottom).toBe(
    'calc(14px + env(safe-area-inset-bottom))'
  );
  expect(find('.floating-nav-shell')).not.toBeNull();

  // The old detached floating + FAB is completely gone.
  expect(find('[aria-label="Create post or story"]')).toBeNull();
  expect(happyWindow.document.querySelectorAll(createButton)).toHaveLength(1);

  // Chat preserves its subtle unread indicator dot.
  expect(
    find('[data-testid="bottom-nav-chat"] [data-unread-dot="true"]')
  ).not.toBeNull();

  const create = find('[data-testid="bottom-nav-create"]');
  expect(create).not.toBeNull();
  expect(create?.className).toContain('active:scale-95');
  expect(create?.className).not.toContain('bg-white');

  const diamond = create?.querySelector(
    '[data-diamond="true"]'
  ) as HTMLElement | null;
  expect(diamond).not.toBeNull();
  expect(diamond?.style.width).toBe('34px');
  expect(diamond?.style.height).toBe('34px');
  expect(diamond?.style.borderRadius).toBe('10px');
  expect(diamond?.style.transform).toBe('rotate(45deg)');
  expect(diamond?.style.background).toContain(
    'linear-gradient(135deg, #3f3f46 0%, #1c1c1f 48%, #09090b 100%)'
  );
  expect(diamond?.style.border).toBe('1px solid rgba(255, 255, 255, 0.24)');
  expect(diamond?.style.boxShadow).toContain(
    'inset 0 1px 0 rgba(255, 255, 255, 0.22)'
  );
  expect(diamond?.style.boxShadow).toContain(
    '0 6px 16px rgba(0, 0, 0, 0.55)'
  );

  const glyphWrap = diamond?.firstElementChild as HTMLElement | null;
  expect(glyphWrap?.style.transform).toBe('rotate(-45deg)');
  expect(glyphWrap?.style.display).toBe('flex');
  expect(glyphWrap?.style.alignItems).toBe('center');
  expect(glyphWrap?.style.justifyContent).toBe('center');

  const plusSvg = glyphWrap?.querySelector('svg');
  expect(plusSvg?.getAttribute('width')).toBe('18');
  expect(plusSvg?.getAttribute('height')).toBe('18');
  const plusPath = plusSvg?.querySelector('path');
  expect(plusPath?.getAttribute('stroke')).toBe('#ffffff');
  expect(plusPath?.getAttribute('stroke-width')).toBe('2.2');
  expect(plusPath?.getAttribute('stroke-linecap')).toBe('round');

  // Theme-ready CSS variables include OLED dark defaults and a light override.
  const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8');
  expect(css).toContain('--floating-nav-bg: rgba(14, 14, 16, 0.78)');
  expect(css).toContain('--floating-nav-bg: rgba(255, 255, 255, 0.78)');
});

test('center diamond opens the ultra-minimal Create sheet with only New Post and New Story', async () => {
  await render();

  for (const [index, action] of ['post', 'story'].entries()) {
    await click(createButton);
    const dialog = find(sheet);
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toBe('New PostNew Story');
    expect(
      [...(dialog?.querySelectorAll('button') ?? [])].map(
        (row) => row.textContent
      )
    ).toEqual(['New Post', 'New Story']);
    expect(dialog?.textContent).not.toContain('24h');
    expect(
      dialog?.querySelector('[aria-label*="Close"], .lucide-x, p, small')
    ).toBeNull();

    await act(async () => {
      dialog?.querySelectorAll('button')[index]?.click();
    });
    expect(find(sheet)).toBeNull();
    expect(actions[index]).toBe(action);
  }
  expect(actions).toEqual(['post', 'story']);
});

test('backdrop, Escape and native Back dismiss the Create sheet without invoking a creation flow', async () => {
  await render();

  await click(createButton);
  await cliqueOnSheet();
  expect(find(sheet)).toBeNull();

  await click(createButton);
  await act(async () => {
    happyWindow.dispatchEvent(
      new happyWindow.KeyboardEvent('keydown', {
        key: 'Escape',
      }) as unknown as Parameters<typeof happyWindow.dispatchEvent>[0]
    );
  });
  expect(find(sheet)).toBeNull();

  await click(createButton);
  await act(async () => {
    happyWindow.dispatchEvent(
      new happyWindow.PopStateEvent('popstate', {
        state: { __hydIndex: 0 },
      }) as unknown as Parameters<typeof happyWindow.dispatchEvent>[0]
    );
  });
  expect(find(sheet)).toBeNull();
  expect(happyWindow.document.documentElement.dataset.scrollLocked).toBeUndefined();
  expect(actions).toEqual([]);

  async function cliqueOnSheet() {
    const dialog = find(sheet);
    if (!dialog) throw new Error('Create sheet is not open');
    await act(async () => dialog.click());
  }
});

test('swipe cancels short drags and dismisses at 56px without activating a row', async () => {
  await render();
  await click(createButton);
  const row = find(`${sheet} button`) as HTMLButtonElement;
  expect(row).not.toBeNull();

  async function swipe(distance: number) {
    await act(async () => {
      for (const [type, dy] of [
        ['pointerdown', 0],
        ['pointermove', distance],
        ['pointerup', distance],
      ] as const) {
        row.dispatchEvent(
          new happyWindow.PointerEvent(type, {
            bubbles: true,
            pointerId: 1,
            pointerType: 'touch',
            button: 0,
            clientY: 100 + dy,
          }) as unknown as Event
        );
      }
      row.dispatchEvent(
        new happyWindow.MouseEvent('click', {
          bubbles: true,
          detail: 1,
        }) as unknown as Event
      );
    });
  }

  await swipe(55);
  expect(find(sheet)).not.toBeNull();
  await swipe(56);
  expect(find(sheet)).toBeNull();
  expect(actions).toEqual([]);
});

test('scroll hysteresis collapses down >24px, ignores jitter, expands up >14px, and orb tap expands', async () => {
  await render();
  const orb = () => find(orbSelector) as HTMLButtonElement;

  expect(orb().disabled).toBe(true);

  // Not past the strict >24px collapse threshold.
  await scroll(24);
  expect(orb().disabled).toBe(true);

  await scroll(25);
  expect(orb().disabled).toBe(false);
  expect(find('nav [inert]')).not.toBeNull();

  // Upward jitter of 13px and 14px does not expand.
  await scroll(12);
  expect(orb().disabled).toBe(false);
  await scroll(11);
  expect(orb().disabled).toBe(false);

  // A 15px upward move expands.
  await scroll(10);
  expect(orb().disabled).toBe(true);

  // Collapse again from a lower trough and verify no downward flicker.
  await scroll(35);
  expect(orb().disabled).toBe(false);
  await scroll(60);
  expect(orb().disabled).toBe(false);
  await scroll(46);
  expect(orb().disabled).toBe(false);
  await scroll(45);
  expect(orb().disabled).toBe(true);

  // Manual orb tap expands immediately.
  await scroll(100);
  expect(orb().disabled).toBe(false);
  await click(orbSelector);
  expect(orb().disabled).toBe(true);

  // Route changes reset the bar back to expanded.
  await scroll(130);
  expect(orb().disabled).toBe(false);
  await render('/chat');
  expect(orb().disabled).toBe(true);
});

test('collapsed orb is a pixel-aligned 48px circle at left 12px with one dead-center 19px active icon', async () => {
  await render();
  await scroll(80);

  const orb = find(orbSelector) as HTMLButtonElement;
  expect(orb).not.toBeNull();
  expect(orb.className).toContain('collapsed-nav-orb');
  expect(orb.disabled).toBe(false);
  expect(orb.className).toContain('left-3');
  expect(orb.className).not.toContain('scale-');
  expect(orb.style.left).toBe('12px');
  expect(orb.style.bottom).toBe(
    'calc(14px + env(safe-area-inset-bottom))'
  );
  expect(orb.style.width).toBe('48px');
  expect(orb.style.height).toBe('48px');
  expect(orb.style.borderRadius).toBe('9999px');
  expect(orb.style.padding).toBe('0px');
  expect(orb.style.display).toBe('inline-flex');
  expect(orb.style.alignItems).toBe('center');
  expect(orb.style.justifyContent).toBe('center');
  expect(orb.style.lineHeight).toBe('0');
  expect(orb.style.color).toContain('#ffffff');
  expect(orb.style.transform).toBe('');

  // Exactly one icon, no sibling icon bleed and no unread dot in the orb.
  expect(orb.querySelectorAll('svg')).toHaveLength(1);
  expect(orb.querySelectorAll('[data-unread-dot]')).toHaveLength(0);
  const icon = orb.querySelector('svg') as SVGSVGElement;
  expect(icon.getAttribute('width')).toBe('19');
  expect(icon.getAttribute('height')).toBe('19');
  expect(icon.getAttribute('stroke-width')).toBe('2');
  expect(icon.style.transform).toBe('');

  const glyphBox = icon.parentElement as HTMLElement;
  expect(glyphBox.style.display).toBe('inline-flex');
  expect(glyphBox.style.alignItems).toBe('center');
  expect(glyphBox.style.justifyContent).toBe('center');
  expect(glyphBox.style.lineHeight).toBe('0');
  expect(glyphBox.children).toHaveLength(1);

  // Tapping the orb expands the 5-column pill.
  await click(orbSelector);
  expect(orb.disabled).toBe(true);

  // Active tab changes are reflected by the single icon rendered in the orb.
  await click('[data-testid="bottom-nav-chat"]');
  expect(
    find('nav [aria-current]')?.getAttribute('aria-label')
  ).toBe('Chat');
  await scroll(120);
  expect(orb.disabled).toBe(false);
  const chatIcon = orb.querySelector('svg') as SVGSVGElement;
  expect(chatIcon.getAttribute('width')).toBe('19');
  expect(chatIcon.getAttribute('height')).toBe('19');
  expect(chatIcon.getAttribute('fill')).toBe('currentColor');
  expect(orb.querySelectorAll('svg')).toHaveLength(1);
  expect(orb.querySelectorAll('[data-unread-dot]')).toHaveLength(0);
});

test('useScrollCollapse supports custom thresholds and manual expand/collapse controls', async () => {
  function Harness({ options }: { options?: ScrollCollapseOptions }) {
    const { isCollapsed, expand, collapse } = useScrollCollapse(
      'harness-route',
      options
    );
    return h(
      'div',
      null,
      h('div', {
        'data-testid': 'collapse-state',
        'data-collapsed': String(isCollapsed),
      }),
      h(
        'button',
        { type: 'button', 'data-testid': 'manual-collapse', onClick: collapse },
        'collapse'
      ),
      h(
        'button',
        { type: 'button', 'data-testid': 'manual-expand', onClick: expand },
        'expand'
      )
    );
  }

  const options: ScrollCollapseOptions = {
    collapseThreshold: 30,
    expandThreshold: 20,
  };
  const isCollapsed = () =>
    find('[data-testid="collapse-state"]')?.getAttribute('data-collapsed') ===
    'true';

  await act(async () => {
    root.render(h(Harness, { options }));
  });
  expect(isCollapsed()).toBe(false);

  await scroll(30);
  expect(isCollapsed()).toBe(false);
  await scroll(31);
  expect(isCollapsed()).toBe(true);

  await scroll(12);
  expect(isCollapsed()).toBe(true);
  await scroll(10);
  expect(isCollapsed()).toBe(false);

  await click('[data-testid="manual-collapse"]');
  expect(isCollapsed()).toBe(true);
  await click('[data-testid="manual-expand"]');
  expect(isCollapsed()).toBe(false);
});

test('the inbox scrolls independently and unrelated scrollers do not collapse the bar', async () => {
  await render();
  await click('[data-testid="bottom-nav-chat"]');
  const inbox = happyWindow.document.createElement('div');
  inbox.className = 'cc-inbox';
  const list = happyWindow.document.createElement('div');
  inbox.appendChild(list);
  happyWindow.document.body.appendChild(inbox);

  const scrollList = (y: number) =>
    act(async () => {
      list.scrollTop = y;
      list.dispatchEvent(new happyWindow.Event('scroll'));
      await new Promise<void>((resolve) => {
        happyWindow.requestAnimationFrame(() => resolve());
      });
    });

  const orb = () => find(orbSelector) as HTMLButtonElement;
  await scrollList(60);
  expect(orb().disabled).toBe(true);
  list.className = 'cc-tab';
  await scrollList(90);
  expect(orb().disabled).toBe(false);
  await scrollList(75);
  expect(orb().disabled).toBe(true);
  inbox.remove();
});

test('hidden routes suppress both controls, while the inbox keeps them', async () => {
  for (const route of [
    '/compose',
    '/auth/callback',
    '/login',
    '/signup',
    '/chat/42',
    '/messages/42',
  ]) {
    await render(route);
    expect(find('nav')).toBeNull();
    expect(find(createButton)).toBeNull();
  }
  await render('/chat');
  expect(find('nav')).not.toBeNull();
  expect(find(createButton)).not.toBeNull();
});

test('in-tab conversations, calls and full-screen stories hide chrome until closed', async () => {
  for (const layer of [
    'chat-thread',
    'chat-call',
    'story-viewer',
    'story-creator',
  ]) {
    await render('/', layer);
    expect(find('nav')).toBeNull();
    expect(find(createButton)).toBeNull();
    await render();
    expect(find('nav')).not.toBeNull();
  }
});
