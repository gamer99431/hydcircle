// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Window } from 'happy-dom';
import {
  act,
  createElement as h,
  type ComponentType,
  type ReactElement,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  CATEGORY_LIMIT_NOTICE,
  CIRCLE_CATEGORIES,
  CreateCircleForm,
  DEFAULT_MATURE_CONTENT_PREFERENCES,
  MATURE_AGE_GATE_SUBTITLE,
  MATURE_CONTENT_PREFERENCES_STORAGE_KEY,
  MATURE_MEDIA_REVEAL_LABEL,
  MAX_CIRCLE_CATEGORIES,
  MAX_CIRCLE_DESCRIPTION_LENGTH,
  MatureAgeGateModal,
  MatureContentSettings,
  MatureMediaBlur,
  clampCircleDescription,
  clearLocalMaturePreferences,
  confirmMatureAge,
  createCircleWithMetadata,
  filterCircleCategories,
  filterSafeCircles,
  getSafeCircles,
  isCircleVisibleUnderMaturePolicy,
  loadMaturePreferences,
  readLocalMaturePreferences,
  resolveMaturePreferencesFromProfile,
  saveMaturePreferences,
  searchCircleCategories,
  slugifyCircleName,
  toMatureProfileFields,
  validateCircleCategories,
  validateCircleDescription,
  validateCircleName,
  validateCreateCircleInput,
  writeLocalMaturePreferences,
  type CreatedCircleRecord,
  type MatureContentPreferences,
  type MaturePreferencesStorageLike,
} from '../index';

const EXPECTED_24_CATEGORIES = [
  'Technology & AI',
  'Startups & Founders',
  'Motorcycles & Rides',
  'Food & Chai',
  'Fitness & Running',
  'Gaming & Esports',
  'Music & Concerts',
  'Movies & Cinema',
  'Anime & Manga',
  'Photography & Film',
  'Art & Design',
  'Books & Writing',
  'Travel & Weekend Trips',
  'Sports & Cricket',
  'Campus & Students',
  'Career & Jobs',
  'Finance & Investing',
  'Pets & Animals',
  'Nightlife & Social',
  'Fashion & Streetwear',
  'Wellness & Mindfulness',
  'DIY & Cars',
  'Comedy & Memes',
  'Neighborhood & Local',
] as const;

let happyWindow: Window;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  happyWindow = new Window({ url: 'https://example.org/' });
  happyWindow.localStorage.clear();
  const globals = globalThis as Record<string, unknown>;
  globals.window = happyWindow;
  globals.document = happyWindow.document;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(happyWindow.document.body as unknown as Document);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  happyWindow.close();
  const globals = globalThis as Record<string, unknown>;
  delete globals.window;
  delete globals.document;
  delete globals.IS_REACT_ACT_ENVIRONMENT;
});

const find = (selector: string) =>
  document.querySelector(selector) as HTMLElement | null;

function renderElement(element: ReactElement) {
  return act(async () => {
    root.render(element);
  });
}

function renderComponent<P extends object>(
  Component: ComponentType<P>,
  props: P
) {
  return renderElement(h(Component, props));
}

function changeTextValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string
) {
  return act(async () => {
    const previousValue = element.value;
    element.value = value;
    const tracker = (
      element as unknown as {
        _valueTracker?: { setValue(v: string): void };
      }
    )._valueTracker;
    tracker?.setValue(previousValue);
    element.dispatchEvent(
      new happyWindow.Event('input', { bubbles: true }) as unknown as Event
    );
    element.dispatchEvent(
      new happyWindow.Event('change', { bubbles: true }) as unknown as Event
    );
  });
}

function createMemoryStorage(): MaturePreferencesStorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('CIRCLE_CATEGORIES & category search', () => {
  test('exports exact 24 unique city categories matching product specification', () => {
    expect(CIRCLE_CATEGORIES).toHaveLength(24);
    expect(new Set(CIRCLE_CATEGORIES).size).toBe(24);
    expect([...CIRCLE_CATEGORIES]).toEqual([...EXPECTED_24_CATEGORIES]);
    expect(MAX_CIRCLE_DESCRIPTION_LENGTH).toBe(180);
    expect(MAX_CIRCLE_CATEGORIES).toBe(3);
  });

  test('filters categories case-insensitively with whitespace normalization', () => {
    expect(filterCircleCategories('')).toHaveLength(24);
    expect(filterCircleCategories('   ')).toHaveLength(24);
    expect(searchCircleCategories('  esports ')).toEqual(['Gaming & Esports']);
    expect(filterCircleCategories('AI')).toEqual([
      'Technology & AI',
      'Food & Chai',
    ]);
    expect(filterCircleCategories('startups   &   founders')).toEqual([
      'Startups & Founders',
    ]);
    expect(filterCircleCategories('quantum-submarines')).toEqual([]);
  });
});

describe('Create Circle validators (name, slug, 180-char description, max-3 categories)', () => {
  test('validates name bounds (2..50 chars) and deterministic clean slug preview', () => {
    expect(validateCircleName('A').valid).toBe(false);
    expect(validateCircleName('AI').valid).toBe(true);
    expect(validateCircleName('X'.repeat(50)).valid).toBe(true);
    expect(validateCircleName('X'.repeat(51)).valid).toBe(false);

    expect(slugifyCircleName('  Hyderabad Tech & AI Builders! ')).toBe(
      'hyderabad-tech-ai-builders'
    );
    const taken = new Set(['hyderabad-riders', 'hyderabad-riders-2']);
    expect(slugifyCircleName('Hyderabad Riders', taken)).toBe(
      'hyderabad-riders-3'
    );
  });

  test('accepts descriptions <= 180 chars and rejects 181+ chars', () => {
    expect(validateCircleDescription('').valid).toBe(true);
    const exact180 = 'a'.repeat(180);
    const res180 = validateCircleDescription(exact180);
    expect(res180.valid).toBe(true);
    expect(res180.length).toBe(180);
    expect(res180.remaining).toBe(0);

    const tooLong181 = 'a'.repeat(181);
    const res181 = validateCircleDescription(tooLong181);
    expect(res181.valid).toBe(false);
    expect(res181.error).toContain('180');
    expect(clampCircleDescription(tooLong181)).toHaveLength(180);
  });

  test('enforces 1..3 valid categories and rejects 0, 4, or unsupported categories', () => {
    expect(validateCircleCategories([]).valid).toBe(false);

    const validThree = validateCircleCategories([
      'Technology & AI',
      'Startups & Founders',
      'Career & Jobs',
    ]);
    expect(validThree.valid).toBe(true);
    expect(validThree.value).toEqual([
      'Technology & AI',
      'Startups & Founders',
      'Career & Jobs',
    ]);

    const four = validateCircleCategories([
      'Technology & AI',
      'Startups & Founders',
      'Career & Jobs',
      'Food & Chai',
    ]);
    expect(four.valid).toBe(false);
    expect(four.error).toBe(CATEGORY_LIMIT_NOTICE);

    const unsupported = validateCircleCategories(['Underwater Basket Weaving']);
    expect(unsupported.valid).toBe(false);
    expect(unsupported.error).toContain('Unsupported circle category');
  });

  test('validateCreateCircleInput normalizes camelCase and snake_case inputs', () => {
    const valid = validateCreateCircleInput({
      name: '  Jubilee Night Owls ',
      description: 'Late-night coffee, music, and cinema talks.',
      categories: ['Nightlife & Social', 'Music & Concerts'],
      is_mature: true,
      city_slug: 'hyderabad',
      visibility: 'public',
    });
    expect(valid.valid).toBe(true);
    expect(valid.normalized.slug).toBe('jubilee-night-owls');
    expect(valid.normalized.isMature).toBe(true);
    expect(valid.normalized.citySlug).toBe('hyderabad');
  });
});

describe('Mature (18+) preferences & hard-filter enforcement', () => {
  test('defaults to showMatureContent=false and blurMatureMedia=true', () => {
    expect(DEFAULT_MATURE_CONTENT_PREFERENCES).toEqual({
      showMatureContent: false,
      blurMatureMedia: true,
      matureAgeConfirmedAt: null,
    });

    const storage = createMemoryStorage();
    expect(readLocalMaturePreferences(storage)).toEqual({
      showMatureContent: false,
      blurMatureMedia: true,
      matureAgeConfirmedAt: null,
    });
    expect(resolveMaturePreferencesFromProfile({})).toEqual({
      showMatureContent: false,
      blurMatureMedia: true,
      matureAgeConfirmedAt: null,
    });
  });

  test('persists and loads mature preferences across local fallback and profile fields', async () => {
    const storage = createMemoryStorage();
    const saved = await saveMaturePreferences(
      {
        showMatureContent: true,
        blurMatureMedia: false,
        matureAgeConfirmedAt: '2026-12-30T14:05:00.000Z',
      },
      { isLocalPreview: true, storage }
    );
    expect(saved.showMatureContent).toBe(true);
    expect(saved.blurMatureMedia).toBe(false);
    expect(
      storage.getItem(MATURE_CONTENT_PREFERENCES_STORAGE_KEY)
    ).not.toBeNull();

    const loaded = await loadMaturePreferences({
      isLocalPreview: true,
      storage,
    });
    expect(loaded).toEqual(saved);
    expect(toMatureProfileFields(loaded)).toEqual({
      show_mature_content: true,
      blur_mature_media: false,
      mature_age_confirmed_at: '2026-12-30T14:05:00.000Z',
    });

    writeLocalMaturePreferences(DEFAULT_MATURE_CONTENT_PREFERENCES, storage);
    const confirmed = await confirmMatureAge(
      readLocalMaturePreferences(storage),
      { isLocalPreview: true, storage },
      '2026-12-31T10:00:00.000Z'
    );
    expect(confirmed.showMatureContent).toBe(true);
    expect(confirmed.blurMatureMedia).toBe(true);
    expect(confirmed.matureAgeConfirmedAt).toBe('2026-12-31T10:00:00.000Z');

    clearLocalMaturePreferences(storage);
    expect(readLocalMaturePreferences(storage).showMatureContent).toBe(false);
  });

  test('hard-filters is_mature circles when userAllowsMature is false even if includeMature is true', async () => {
    const sampleCircles = [
      {
        id: 'c-safe',
        city_slug: 'hyderabad',
        name: 'Hyderabad AI Builders',
        slug: 'hyd-ai-builders',
        category: 'Technology & AI',
        categories: ['Technology & AI'],
        description: 'Weekly demos',
        is_mature: false,
      },
      {
        id: 'c-mature',
        city_slug: 'hyderabad',
        name: 'After Hours Social',
        slug: 'after-hours-social',
        category: 'Nightlife & Social',
        categories: ['Nightlife & Social'],
        description: '18+ late-night lounge meetups',
        is_mature: true,
      },
      {
        id: 'c-other-city',
        city_slug: 'bengaluru',
        name: 'BLR Founders',
        slug: 'blr-founders',
        category: 'Startups & Founders',
        is_mature: false,
      },
    ];

    // Tampered includeMature=true while userAllowsMature=false MUST still drop is_mature
    const blockedByUserPref = filterSafeCircles(sampleCircles, {
      citySlug: 'hyderabad',
      includeMature: true,
      userAllowsMature: false,
    });
    expect(blockedByUserPref.map((c) => c.id)).toEqual(['c-safe']);

    // includeMature=false while userAllowsMature=true also hides is_mature
    const notRequested = filterSafeCircles(sampleCircles, {
      citySlug: 'hyderabad',
      includeMature: false,
      userAllowsMature: true,
    });
    expect(notRequested.map((c) => c.id)).toEqual(['c-safe']);

    // Only BOTH includeMature=true AND userAllowsMature=true reveals is_mature
    const allowed = filterSafeCircles(sampleCircles, {
      citySlug: 'hyderabad',
      includeMature: true,
      userAllowsMature: true,
    });
    expect(allowed.map((c) => c.id)).toEqual(['c-safe', 'c-mature']);

    expect(
      isCircleVisibleUnderMaturePolicy(sampleCircles[1], {
        city_slug: 'hyderabad',
        include_mature: true,
        user_allows_mature: false,
      })
    ).toBe(false);

    // Defensive RPC check: even if a mocked RPC returned an 18+ row, userAllowsMature=false strips it
    const tamperedRpcClient = {
      rpc: async () => ({ data: sampleCircles.slice(0, 2), error: null }),
    } as unknown as SupabaseClient;

    const rpcFiltered = await getSafeCircles({
      citySlug: 'hyderabad',
      includeMature: true,
      userAllowsMature: false,
      client: tamperedRpcClient,
    });
    expect(rpcFiltered.map((c) => c.id)).toEqual(['c-safe']);

    const rpcAllowed = await getSafeCircles({
      citySlug: 'hyderabad',
      includeMature: true,
      userAllowsMature: true,
      client: tamperedRpcClient,
    });
    expect(rpcAllowed.map((c) => c.id)).toEqual(['c-safe', 'c-mature']);
  });
});

describe('UI Components: CreateCircleForm, MatureContentSettings, MatureAgeGateModal, MatureMediaBlur', () => {
  test('CreateCircleForm renders 180-char counter, filters 24 categories, caps at 3 with inline notice, and creates 18+ circle', async () => {
    let createdCircle: CreatedCircleRecord | null = null;

    await renderComponent(CreateCircleForm, {
      activeCity: 'hyderabad',
      cityName: 'Hyderabad',
      currentUserId: 'user-1',
      isLocalPreview: true,
      onCreated: (circle) => {
        createdCircle = circle;
      },
    });

    expect(find('[data-testid="create-circle-description-counter"]')?.textContent).toBe(
      '0 / 180'
    );
    expect(find('[data-testid="create-circle-mature-subtitle"]')?.textContent).toBe(
      MATURE_AGE_GATE_SUBTITLE
    );
    const matureToggle = find('[data-testid="create-circle-mature-toggle"]');
    expect(matureToggle?.getAttribute('aria-checked')).toBe('false');

    // All 24 category chips render initially
    const categoryList = find('[data-testid="create-circle-category-list"]');
    expect(categoryList?.querySelectorAll('button').length).toBe(24);

    // Search filters in real time
    const searchInput = find(
      '[data-testid="create-circle-category-search"]'
    ) as HTMLInputElement;
    await changeTextValue(searchInput, 'anime');
    expect(categoryList?.querySelectorAll('button').length).toBe(1);
    await act(async () => {
      find('[data-testid="create-circle-category-search-clear"]')?.click();
    });
    expect(categoryList?.querySelectorAll('button').length).toBe(24);

    // Select 3 categories, then attempt a 4th -> inline monochrome notice
    await act(async () => {
      find('[data-testid="create-circle-category-technology-ai"]')?.click();
      find('[data-testid="create-circle-category-startups-founders"]')?.click();
      find('[data-testid="create-circle-category-nightlife-social"]')?.click();
    });
    expect(
      find('[data-testid="create-circle-category-counter"]')?.textContent
    ).toContain('3 / 3');
    expect(find('[data-testid="create-circle-category-error"]')).toBeNull();

    await act(async () => {
      find('[data-testid="create-circle-category-food-chai"]')?.click();
    });
    expect(
      find('[data-testid="create-circle-category-error"]')?.textContent
    ).toBe(CATEGORY_LIMIT_NOTICE);
    expect(
      find('[data-testid="create-circle-category-food-chai"]')?.getAttribute(
        'aria-pressed'
      )
    ).toBe('false');

    // Enter name, 185-char string (clamped to 180), toggle Mature ON, and submit
    const nameInput = find(
      '[data-testid="create-circle-name-input"]'
    ) as HTMLInputElement;
    const descInput = find(
      '[data-testid="create-circle-description-input"]'
    ) as HTMLTextAreaElement;
    await changeTextValue(nameInput, 'Hyderabad Late Night Founders');
    expect(find('[data-testid="create-circle-slug-preview"]')?.textContent).toContain(
      '/hyderabad-late-night-founders'
    );

    await changeTextValue(descInput, 'x'.repeat(185));
    expect(descInput.value).toHaveLength(180);
    expect(
      find('[data-testid="create-circle-description-counter"]')?.textContent
    ).toBe('180 / 180');

    await act(async () => {
      matureToggle?.click();
    });
    expect(matureToggle?.getAttribute('aria-checked')).toBe('true');

    await act(async () => {
      find('[data-testid="create-circle-form"]')?.dispatchEvent(
        new happyWindow.Event('submit', {
          bubbles: true,
          cancelable: true,
        }) as unknown as Event
      );
    });

    expect(createdCircle).not.toBeNull();
    expect(createdCircle!.slug).toBe('hyderabad-late-night-founders');
    expect(createdCircle!.categories).toEqual([
      'Technology & AI',
      'Startups & Founders',
      'Nightlife & Social',
    ]);
    expect(createdCircle!.is_mature).toBe(true);
    expect(createdCircle!.description).toHaveLength(180);
  });

  test('MatureContentSettings gates first activation behind MatureAgeGateModal', async () => {
    const storage = createMemoryStorage();
    const updates: MatureContentPreferences[] = [];

    await renderComponent(MatureContentSettings, {
      isLocalPreview: true,
      storage,
      onChange: (next) => updates.push(next),
    });

    const showSwitch = find('[data-testid="mature-show-toggle"]') as HTMLButtonElement;
    const blurSwitch = find('[data-testid="mature-blur-toggle"]') as HTMLButtonElement;
    expect(showSwitch.getAttribute('aria-checked')).toBe('false');
    expect(blurSwitch.getAttribute('aria-checked')).toBe('true');
    expect(blurSwitch.disabled).toBe(true);

    // Tapping Show Mature opens the monochrome Age Entry Gate instead of flipping immediately
    await act(async () => {
      showSwitch.click();
    });
    expect(find('[data-testid="mature-age-gate-modal"]')).not.toBeNull();
    expect(showSwitch.getAttribute('aria-checked')).toBe('false');

    // Cancelling leaves Show Mature OFF
    await act(async () => {
      find('[data-testid="mature-age-gate-cancel"]')?.click();
    });
    expect(find('[data-testid="mature-age-gate-modal"]')).toBeNull();
    expect(showSwitch.getAttribute('aria-checked')).toBe('false');

    // Re-open and confirm 18+
    await act(async () => {
      showSwitch.click();
    });
    await act(async () => {
      find('[data-testid="mature-age-gate-confirm"]')?.click();
    });
    expect(find('[data-testid="mature-age-gate-modal"]')).toBeNull();
    expect(showSwitch.getAttribute('aria-checked')).toBe('true');
    expect(blurSwitch.disabled).toBe(false);
    expect(updates.at(-1)?.showMatureContent).toBe(true);
    expect(updates.at(-1)?.matureAgeConfirmedAt).not.toBeNull();

    // Toggling Blur 18+ Media works once Show Mature is ON
    await act(async () => {
      blurSwitch.click();
    });
    expect(blurSwitch.getAttribute('aria-checked')).toBe('false');
    expect(updates.at(-1)?.blurMatureMedia).toBe(false);
  });

  test('MatureAgeGateModal and MatureMediaBlur handle standalone age confirm and tap-to-reveal', async () => {
    let confirmedIso: string | null = null;
    await renderComponent(MatureAgeGateModal, {
      open: true,
      onConfirm: (ts) => {
        confirmedIso = ts;
      },
      onCancel: () => {},
    });
    await act(async () => {
      find('[data-testid="mature-age-gate-confirm"]')?.click();
    });
    expect(confirmedIso).not.toBeNull();

    let revealCount = 0;
    await renderElement(
      h(MatureMediaBlur, {
        isMature: true,
        blurMatureMedia: true,
        onReveal: () => {
          revealCount += 1;
        },
        children: h('img', {
          src: 'https://example.org/mature.jpg',
          alt: 'Mature preview',
        }),
      })
    );

    const blurRoot = find('[data-testid="mature-media-blur"]');
    expect(blurRoot?.getAttribute('data-revealed')).toBe('false');
    const revealBtn = find('[data-testid="mature-media-reveal"]');
    expect(revealBtn?.textContent).toContain(MATURE_MEDIA_REVEAL_LABEL);

    await act(async () => {
      revealBtn?.click();
    });
    expect(blurRoot?.getAttribute('data-revealed')).toBe('true');
    expect(find('[data-testid="mature-media-reveal"]')).toBeNull();
    expect(revealCount).toBe(1);

    // Non-mature media renders unblurred
    await renderElement(
      h(MatureMediaBlur, {
        isMature: false,
        blurMatureMedia: true,
        children: h('span', null, 'Safe image'),
      })
    );
    expect(find('[data-testid="mature-media-safe"]')).not.toBeNull();
  });

  test('createCircleWithMetadata persists locally in preview mode and validates strictly', async () => {
    await expect(
      createCircleWithMetadata(
        {
          name: 'X',
          description: 'Too short name',
          categories: ['Technology & AI'],
        },
        { isLocalPreview: true }
      )
    ).rejects.toThrow();

    const result = await createCircleWithMetadata(
      {
        name: 'Banjara Hills Book Club',
        description: 'Weekend fiction & essays over filter coffee.',
        categories: ['Books & Writing', 'Food & Chai'],
        isMature: false,
        visibility: 'public',
      },
      { isLocalPreview: true, currentUserId: 'reader-1' }
    );
    expect(result.circle.slug).toBe('banjara-hills-book-club');
    expect(result.circle.categories).toEqual(['Books & Writing', 'Food & Chai']);
    expect(result.creatorMember.role).toBe('admin');
  });
});

describe('SQL migration 20261230140500_circle_categories_and_mature_18.sql', () => {
  test('contains idempotent schema additions, <=180 / <=3 checks, GIN index, and server-enforced get_safe_circles RPC', () => {
    const sqlPath = join(
      process.cwd(),
      'supabase/migrations/20261230140500_circle_categories_and_mature_18.sql'
    );
    const sql = readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS categories text[]');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS is_mature boolean');
    expect(sql).toContain('char_length(coalesce(description');
    expect(sql).toContain('<= 180');
    expect(sql).toContain('cardinality(categories) <= 3');
    expect(sql).toContain('USING gin (categories)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS show_mature_content boolean NOT NULL DEFAULT false');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS blur_mature_media boolean NOT NULL DEFAULT true');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS mature_age_confirmed_at timestamptz');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_safe_circles');
    expect(sql).toContain('v_user_allows_mature');
  });
});

describe('Audit regression fixes (join_question, mature toggle commit order, RLS migration)', () => {
  test('validates join_question length between 3 and 240 chars to match DB CHECK constraint', () => {
    expect(
      validateCreateCircleInput({
        name: 'Weekend Riders',
        description: 'Sunday rides',
        categories: ['Motorcycles & Rides'],
        joinQuestion: '?',
      }).fieldErrors.joinQuestion
    ).toBe('Join question must be between 3 and 240 characters.');

    expect(
      validateCreateCircleInput({
        name: 'Weekend Riders',
        description: 'Sunday rides',
        categories: ['Motorcycles & Rides'],
        joinQuestion: 'x'.repeat(241),
      }).fieldErrors.joinQuestion
    ).toBe('Join question must be between 3 and 240 characters.');

    expect(
      validateCreateCircleInput({
        name: 'Weekend Riders',
        description: 'Sunday rides',
        categories: ['Motorcycles & Rides'],
        joinQuestion: 'Why join?',
      }).valid
    ).toBe(true);
  });

  test('MatureContentSettings awaits DB save before calling onChange in live mode', async () => {
    const events: string[] = [];
    let releaseUpdate!: () => void;
    const mockClient = {
      from: () => ({
        update: () => ({
          eq: () =>
            new Promise<{ error: null }>((resolve) => {
              events.push('update-started');
              releaseUpdate = () => {
                events.push('update-finished');
                resolve({ error: null });
              };
            }),
        }),
      }),
    } as unknown as SupabaseClient;

    await renderComponent(MatureContentSettings, {
      userId: 'live-user-1',
      isLocalPreview: false,
      client: mockClient,
      storage: createMemoryStorage(),
      preferences: {
        showMatureContent: false,
        blurMatureMedia: true,
        matureAgeConfirmedAt: '2026-12-30T00:00:00.000Z',
      },
      onChange: (next) => {
        events.push(`onChange:${next.showMatureContent}`);
      },
    });

    await act(async () => {
      find('[data-testid="mature-show-toggle"]')?.click();
    });
    expect(events).toEqual(['update-started']);

    await act(async () => {
      releaseUpdate();
    });
    expect(events).toEqual([
      'update-started',
      'update-finished',
      'onChange:true',
    ]);
  });

  test('audit RLS migration switches public visibility policies to public_profiles, restores staff post delete, and gates mature circles', () => {
    const sqlPath = join(
      process.cwd(),
      'supabase/migrations/20270101053000_audit_rls_and_policy_fixes.sql'
    );
    const sql = readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('from public.public_profiles pr');
    expect(sql).toContain('from public.public_profiles p');
    expect(sql).not.toMatch(/from public\.profiles\s+(pr|p)\b[^\n]*is_private/);
    expect(sql).toContain('create policy "posts_delete_own_or_staff"');
    expect(sql).toContain('public.is_staff((select auth.uid()))');
    expect(sql).toContain('create policy "circles_select_authenticated"');
    expect(sql).toContain('coalesce(p.show_mature_content, false) = true');
  });
});
