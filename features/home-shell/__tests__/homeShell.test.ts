// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import {
  AppHistoryProvider,
  useAppHistoryController,
} from '@/lib/use-app-history';
import {
  ACTIVE_CITY_STORAGE_KEY,
  DEFAULT_CITY_OPTIONS,
  INVITE_FRIENDS_URL,
  buildCityOptions,
  formatCompactLiveCount,
  getSidebarItems,
  loadActiveCitySlug,
  readStoredActiveCitySlug,
  saveActiveCitySlug,
  CitySwitcherModal,
  HomeSidebarDrawer,
  HomeTopHeader,
  type CityOption,
  type SidebarActionId,
} from '../index';

let root: Root;
let happyWindow: Window;

beforeEach(() => {
  happyWindow = new Window({ url: 'https://example.org/' });
  happyWindow.localStorage.clear();
  const globals = globalThis as Record<string, unknown>;
  globals.window = happyWindow;
  globals.document = happyWindow.document;
  globals.navigator = happyWindow.navigator;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(happyWindow.document.body as unknown as HTMLElement);
});

afterEach(async () => {
  await act(async () => root.unmount());
  happyWindow.close();
  const globals = globalThis as Record<string, unknown>;
  delete globals.window;
  delete globals.document;
  delete globals.navigator;
  delete globals.IS_REACT_ACT_ENVIRONMENT;
});

const find = (selector: string) =>
  happyWindow.document.querySelector(selector) as HTMLElement | null;
const all = (selector: string) =>
  Array.from(
    happyWindow.document.querySelectorAll(selector)
  ) as unknown as HTMLElement[];

function render(element: React.ReactElement) {
  return act(async () => {
    root.render(element);
  });
}

async function click(element: HTMLElement | null) {
  if (!element) throw new Error('Expected element to click');
  await act(async () => {
    element.click();
  });
}

async function pressEscape() {
  await act(async () => {
    happyWindow.dispatchEvent(
      new happyWindow.KeyboardEvent('keydown', {
        key: 'Escape',
      }) as unknown as Parameters<typeof happyWindow.dispatchEvent>[0]
    );
  });
}

const sampleCities: CityOption[] = [
  { slug: 'hyderabad', name: 'Hyderabad', isLive: true, onlineCount: 1234 },
  { slug: 'bengaluru', name: 'Bengaluru', isLive: true, onlineCount: 12 },
  { slug: 'mumbai', name: 'Mumbai', isLive: false, onlineCount: 999 },
  { slug: 'delhi-ncr', name: 'Delhi NCR', isLive: false },
  { slug: 'pune', name: 'Pune', isLive: false },
  { slug: 'chennai', name: 'Chennai', isLive: false },
];

describe('city shell utilities', () => {
  test('formatCompactLiveCount enforces exact, K, M, clamping, and never appends live', () => {
    expect(formatCompactLiveCount(0)).toBe('0');
    expect(formatCompactLiveCount(7)).toBe('7');
    expect(formatCompactLiveCount(999)).toBe('999');
    expect(formatCompactLiveCount(1000)).toBe('1K');
    expect(formatCompactLiveCount(1500)).toBe('1.5K');
    expect(formatCompactLiveCount(12_500)).toBe('12.5K');
    expect(formatCompactLiveCount(1_000_000)).toBe('1M');
    expect(formatCompactLiveCount(1_250_000)).toBe('1.3M');
    expect(formatCompactLiveCount(-20)).toBe('0');
    expect(formatCompactLiveCount(Number.NaN)).toBe('0');
    expect(formatCompactLiveCount(Number.POSITIVE_INFINITY)).toBe('0');
    expect(formatCompactLiveCount(123_456)).not.toContain('live');
  });

  test('DEFAULT_CITY_OPTIONS and buildCityOptions preserve locked cities and append live directory cities', () => {
    expect(DEFAULT_CITY_OPTIONS.map((city) => city.name)).toEqual([
      'Hyderabad',
      'Bengaluru',
      'Mumbai',
      'Delhi NCR',
      'Pune',
      'Chennai',
    ]);
    expect(DEFAULT_CITY_OPTIONS.map((city) => city.isLive)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);

    const merged = buildCityOptions(
      [
        { slug: 'bengaluru', name: 'Bengaluru', is_live: true },
        { slug: 'jaipur', name: 'Jaipur', isLive: true },
        { slug: 'surat', name: 'Surat', isLive: false },
        { slug: 'hyderabad', name: 'Hyderabad', is_live: true },
      ],
      { hyderabad: 1500, bengaluru: 12, jaipur: 1_050_000 }
    );

    expect(merged.map((city) => city.slug)).toContain('jaipur');
    expect(merged.map((city) => city.slug)).not.toContain('surat');
    expect(merged.find((city) => city.slug === 'bengaluru')?.isLive).toBe(true);
    expect(merged.find((city) => city.slug === 'jaipur')?.isLive).toBe(true);
    expect(merged.find((city) => city.slug === 'hyderabad')?.onlineCount).toBe(1500);
    expect(merged.find((city) => city.slug === 'mumbai')?.isLive).toBe(false);
  });

  test('getSidebarItems returns the exact 11 locked labels', () => {
    expect(getSidebarItems('Hyderabad').map((item) => item.label)).toEqual([
      'Explore Hyderabad',
      'Meetups & Events',
      'Your Circles',
      'Top Voices',
      'Saved',
      'Drafts',
      'Activity History',
      'Live Themes',
      'Verification (10K+)',
      'Invite Friends',
      'Settings & Privacy',
    ]);
    expect(getSidebarItems('Mumbai')[0]?.label).toBe('Explore Mumbai');
    expect(new Set(getSidebarItems('Hyderabad').map((item) => item.id)).size).toBe(11);
  });

  test('active city slug storage is SSR-safe and persists under the locked key', () => {
    expect(ACTIVE_CITY_STORAGE_KEY).toBe('citycircle_active_city_v1');
    expect(readStoredActiveCitySlug()).toBeNull();
    expect(loadActiveCitySlug()).toBe('hyderabad');
    expect(saveActiveCitySlug('bengaluru')).toBe(true);
    expect(happyWindow.localStorage.getItem(ACTIVE_CITY_STORAGE_KEY)).toBe(
      'bengaluru'
    );
    expect(readStoredActiveCitySlug()).toBe('bengaluru');
    expect(loadActiveCitySlug()).toBe('bengaluru');

    const origWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      expect(readStoredActiveCitySlug()).toBeNull();
      expect(loadActiveCitySlug()).toBe('hyderabad');
      expect(saveActiveCitySlug('mumbai')).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: origWindow,
        configurable: true,
        writable: true,
      });
    }
  });
});

describe('HomeTopHeader', () => {
  test('renders glass menu orb, logo search pill, right slot, and centered feed tabs without city/live count', async () => {
    let menuOpened = 0;
    let searchOpened = 0;
    let selectedTab = '';
    let rightClicked = 0;

    await render(
      h(HomeTopHeader, {
        activeTab: 'for_you',
        onOpenMenu: () => {
          menuOpened += 1;
        },
        onOpenSearch: () => {
          searchOpened += 1;
        },
        onTabChange: (tab: 'for_you' | 'following') => {
          selectedTab = tab;
        },
        rightSlot: h(
          'button',
          {
            type: 'button',
            'data-testid': 'right-slot-button',
            onClick: () => {
              rightClicked += 1;
            },
          },
          'Bell'
        ),
      })
    );

    const header = find('[data-testid="home-top-header"]');
    expect(header).not.toBeNull();
    expect(header?.textContent).not.toContain('Hyderabad');
    expect(header?.textContent?.toLowerCase()).not.toContain('live');
    expect(find('[data-testid="city-switcher-pill"]')).toBeNull();
    expect(find('[data-testid="city-online-count"]')).toBeNull();

    const menu = find('[aria-label="Open menu"]');
    expect(menu).not.toBeNull();
    expect(menu?.style.width).toBe('40px');
    expect(menu?.style.height).toBe('40px');
    expect(menu?.style.borderRadius).toBe('9999px');
    expect(menu?.getAttribute('style')).toContain('--floating-nav-bg');
    expect(menu?.querySelectorAll('line')).toHaveLength(3);
    await click(menu);
    expect(menuOpened).toBe(1);

    const pill = find('[data-testid="home-search-pill"]');
    expect(pill).not.toBeNull();
    expect(pill?.style.height).toBe('40px');
    expect(pill?.style.borderRadius).toBe('9999px');
    expect(pill?.getAttribute('style')).toContain('--floating-nav-bg');
    expect(find('[data-testid="home-search-logo"] svg')).not.toBeNull();
    expect(
      find('[data-testid="home-search-logo"] svg circle')?.getAttribute('fill')
    ).toBe('#2563EB');

    const placeholder = find(
      'input[placeholder="Search CityCircle"]'
    ) as HTMLInputElement | null;
    expect(placeholder).not.toBeNull();
    expect(placeholder?.style.letterSpacing).toBe('-0.015em');
    expect(placeholder?.className).toContain('text-center');
    await click(find('[data-testid="home-search-button"]'));
    expect(searchOpened).toBe(1);
    await act(async () => {
      placeholder?.click();
    });
    expect(searchOpened).toBe(2);

    const rightSlot = find('[data-testid="home-right-slot"]');
    expect(rightSlot?.className).toContain('w-10');
    expect(rightSlot?.className).toContain('h-10');
    expect(rightSlot?.className).toContain('shrink-0');
    expect(find('[data-testid="right-slot-button"]')).not.toBeNull();
    await click(find('[data-testid="right-slot-button"]'));
    expect(rightClicked).toBe(1);

    const tablist = find('[data-testid="home-feed-tablist"]');
    expect(tablist?.textContent).toContain('For You');
    expect(tablist?.textContent).toContain('Following');
    expect(tablist?.textContent).toContain('|');
    expect(tablist?.textContent?.replace(/\s+/g, ' ')).toContain(
      'For You | Following'
    );
    const forYou = find('[data-testid="home-feed-tab-for-you"]');
    const following = find('[data-testid="home-feed-tab-following"]');
    expect(forYou?.getAttribute('role')).toBe('tab');
    expect(forYou?.getAttribute('aria-selected')).toBe('true');
    expect(forYou?.style.letterSpacing).toBe('-0.015em');
    expect(following?.style.letterSpacing).toBe('-0.015em');
    expect(forYou?.className).not.toContain('rounded');
    expect(forYou?.className).not.toContain('bg-[var');
    expect(find('[data-testid="home-feed-tab-underline"]')).not.toBeNull();

    await click(following);
    expect(selectedTab).toBe('following');
  });
});

describe('CitySwitcherModal', () => {
  test('shows live dots/counts, Coming soon for non-live, active checkmark, selection persistence, and no Switch City row', async () => {
    const selected: CityOption[] = [];
    let closed = 0;

    function Harness() {
      const [open, setOpen] = useState(true);
      return h(CitySwitcherModal, {
        open,
        cities: sampleCities,
        activeCitySlug: 'hyderabad',
        onClose: () => {
          closed += 1;
          setOpen(false);
        },
        onSelectCity: (city: CityOption) => {
          selected.push(city);
        },
      });
    }

    await render(h(Harness));

    const dialog = find('[data-testid="city-switcher-dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.textContent).toContain('Select City');
    expect(dialog?.textContent).not.toContain('Switch City');

    const backdrop = find('[data-testid="city-switcher-backdrop"]');
    expect(backdrop).not.toBeNull();
    const rootNode = find('[data-testid="city-switcher-root"]');
    expect(rootNode?.className).toContain('items-center');
    expect(rootNode?.className).toContain('justify-center');
    expect(dialog?.getAttribute('style')).toContain('--floating-nav-bg');
    expect(dialog?.getAttribute('style')).toContain('backdrop-filter');

    // Live active city.
    expect(find('[data-testid="city-live-dot-hyderabad"]')).not.toBeNull();
    expect(
      find('[data-testid="city-live-dot-hyderabad"]')?.style.backgroundColor
    ).toBe('#22c55e');
    expect(find('[data-testid="city-live-count-hyderabad"]')?.textContent).toBe(
      '1.2K'
    );
    expect(find('[data-testid="city-active-check-hyderabad"]')).not.toBeNull();

    // Live non-active city.
    expect(find('[data-testid="city-live-dot-bengaluru"]')).not.toBeNull();
    expect(find('[data-testid="city-live-count-bengaluru"]')?.textContent).toBe(
      '12'
    );
    expect(find('[data-testid="city-active-check-bengaluru"]')).toBeNull();

    // Non-live city: muted Coming soon, no dot/count, disabled.
    const mumbai = find('[data-testid="city-option-mumbai"]') as HTMLButtonElement;
    expect(mumbai.disabled).toBe(true);
    expect(mumbai.textContent).toContain('Coming soon');
    expect(find('[data-testid="city-live-dot-mumbai"]')).toBeNull();
    expect(find('[data-testid="city-live-count-mumbai"]')).toBeNull();
    expect(mumbai.textContent).not.toContain('999');

    // Selecting a live city saves preference, invokes callback, closes.
    await click(find('[data-testid="city-option-bengaluru"]'));
    expect(selected.map((city) => city.slug)).toEqual(['bengaluru']);
    expect(happyWindow.localStorage.getItem(ACTIVE_CITY_STORAGE_KEY)).toBe(
      'bengaluru'
    );
    expect(closed).toBe(1);
    expect(find('[data-testid="city-switcher-dialog"]')).toBeNull();
  });

  test('closes on Escape and backdrop tap', async () => {
    let closed = 0;

    function Harness() {
      const [open, setOpen] = useState(true);
      return h(CitySwitcherModal, {
        open,
        cities: sampleCities,
        activeCitySlug: 'hyderabad',
        onClose: () => {
          closed += 1;
          setOpen(false);
        },
        onSelectCity: () => {},
      });
    }

    await render(h(Harness));
    await pressEscape();
    expect(closed).toBe(1);
    expect(find('[data-testid="city-switcher-dialog"]')).toBeNull();

    closed = 0;
    await render(h(Harness, { key: 'second' }));
    await click(find('[data-testid="city-switcher-backdrop"]'));
    expect(closed).toBe(1);
    expect(find('[data-testid="city-switcher-dialog"]')).toBeNull();
  });
});

describe('HomeSidebarDrawer', () => {
  test('renders glass drawer, city header count without live/switch row, all 11 borderless rows, and verification status', async () => {
    const actions: SidebarActionId[] = [];
    let cityOpened = 0;
    let closed = 0;

    await render(
      h(HomeSidebarDrawer, {
        open: true,
        activeCity: 'hyderabad',
        activeCityName: 'Hyderabad',
        activeCityCount: 1520,
        liveCounts: { hyderabad: 1520 },
        followerCount: 12_400,
        isBlackTickVerified: false,
        onClose: () => {
          closed += 1;
        },
        onOpenCitySwitcher: () => {
          cityOpened += 1;
        },
        onSelectAction: (action: SidebarActionId) => {
          actions.push(action);
        },
      })
    );

    const drawer = find('[data-testid="home-sidebar-drawer"]');
    expect(drawer).not.toBeNull();
    expect(drawer?.getAttribute('role')).toBe('dialog');
    expect(drawer?.getAttribute('aria-modal')).toBe('true');
    expect(
      drawer?.className.includes('w-[min(304px,84vw)]') ||
        drawer?.getAttribute('style')?.includes('min(304px, 84vw)')
    ).toBe(true);
    expect(drawer?.style.maxWidth).toBe('84vw');
    expect(drawer?.getAttribute('style')).toContain('--floating-nav-bg');
    expect(drawer?.getAttribute('style')).toContain('backdrop-filter');
    expect(drawer?.className).toContain('left-0');
    expect(drawer?.textContent).not.toContain('Switch City');

    const cityHeader = find('[data-testid="sidebar-city-header"]');
    expect(cityHeader?.textContent).toContain('Hyderabad ▾');
    expect(cityHeader?.textContent).toContain('1.5K');
    expect(cityHeader?.textContent?.toLowerCase()).not.toContain('live');
    expect(
      find('[data-testid="sidebar-city-live-dot"]')?.style.backgroundColor
    ).toBe('#22c55e');
    expect(find('[data-testid="sidebar-city-live-dot"]')?.className).toBeDefined();
    await click(cityHeader);
    expect(cityOpened).toBe(1);

    const items = all('[data-sidebar-action]');
    expect(items).toHaveLength(11);
    expect(items.map((item) => item.textContent)).toEqual([
      'Explore Hyderabad',
      'Meetups & Events',
      'Your Circles',
      'Top Voices',
      'Saved',
      'Drafts',
      'Activity History',
      'Live Themes',
      'Verification (10K+)Eligible',
      'Invite Friends',
      'Settings & Privacy',
    ]);
    for (const item of items) {
      expect(item.className).not.toContain('border-[var');
      expect(item.className).not.toContain('rounded-full');
      expect(item.className).not.toContain('bg-white');
    }

    const verification = find('[data-testid="sidebar-verification-status"]');
    expect(verification?.textContent).toContain('Eligible');
    expect(verification?.querySelector('svg[aria-label="Verified"]')).not.toBeNull();
    expect(drawer?.textContent).not.toContain('Blue Tick');
    expect(verification?.querySelector('[class*="blue"]')).toBeNull();

    await click(find('[data-testid="sidebar-item-circles"]'));
    expect(actions).toEqual(['circles']);
    await click(find('[data-testid="sidebar-item-live_themes"]'));
    expect(actions).toEqual(['circles', 'live_themes']);
    await click(find('[data-testid="sidebar-item-settings_privacy"]'));
    expect(actions).toEqual(['circles', 'live_themes', 'settings_privacy']);

    await pressEscape();
    expect(closed).toBe(1);
  });

  test('Invite Friends copies the locked URL with inline monochrome feedback and never alerts', async () => {
    let copied = '';
    let alerts = 0;
    Object.defineProperty(happyWindow.navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          copied = value;
        },
      },
      configurable: true,
    });
    (happyWindow as unknown as { alert: () => void }).alert = () => {
      alerts += 1;
    };

    const actions: SidebarActionId[] = [];
    await render(
      h(HomeSidebarDrawer, {
        open: true,
        activeCity: sampleCities[0],
        onClose: () => {},
        onSelectAction: (action: SidebarActionId) => actions.push(action),
      })
    );

    const invite = find('[data-testid="sidebar-item-invite_friends"]');
    await act(async () => {
      invite?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(copied).toBe(INVITE_FRIENDS_URL);
    expect(copied).toBe('https://hydcircle-nine.vercel.app/');
    const feedback = find('[data-testid="sidebar-invite-feedback"]');
    expect(feedback).not.toBeNull();
    expect(feedback?.textContent).toContain('copied');
    expect(feedback?.className).not.toContain('blue');
    expect(feedback?.className).not.toContain('emerald');
    expect(alerts).toBe(0);
    expect(actions).toContain('invite_friends');
  });

  test('dismisses on backdrop and mobile Back-history unwind when hosted in AppHistoryProvider', async () => {
    let closed = 0;

    function Harness() {
      const [open, setOpen] = useState(true);
      const { controller, activeTab, navigateTab } =
        useAppHistoryController();
      return h(
        PathnameContext.Provider,
        { value: '/' },
        h(AppHistoryProvider, {
          controller,
          children: h(HomeSidebarDrawer, {
            open,
            activeCity: sampleCities[0],
            onClose: () => {
              closed += 1;
              setOpen(false);
            },
            onSelectAction: () => {},
          }),
          key: activeTab + String(navigateTab !== undefined),
        })
      );
    }

    await render(h(Harness));
    expect(find('[data-testid="home-sidebar-drawer"]')).not.toBeNull();

    // Backdrop tap.
    await click(find('[data-testid="home-sidebar-backdrop"]'));
    expect(closed).toBe(1);
    expect(find('[data-testid="home-sidebar-drawer"]')).toBeNull();

    // Re-open a fresh drawer and simulate browser Back unwinding the layer.
    closed = 0;
    await render(h(Harness, { key: 'history' }));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.PopStateEvent('popstate', {
          state: { __hydIndex: 0 },
        }) as unknown as Parameters<typeof happyWindow.dispatchEvent>[0]
      );
    });
    expect(closed).toBe(1);
    expect(find('[data-testid="home-sidebar-drawer"]')).toBeNull();
  });
});
