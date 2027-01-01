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
  BorderlessChatInbox,
  CHAT_PREFS_STORAGE_KEY,
  CHAT_THEMES,
  ChatLongPressMenu,
  CleanChatHeader,
  LOCKED_CHAT_PREVIEW_TEXT,
  MESSAGE_REACTIONS_STORAGE_KEY,
  MESSAGE_REACTION_EMOJIS,
  MessageReactionLayer,
  aggregateMessageReactions,
  filterInboxThreadsAndUsers,
  formatReactionPillLabel,
  getInboxPreviewText,
  partitionAndSortInboxThreads,
  readLocalChatPreferences,
  readLocalMessageReactions,
  toggleMessageReactionInList,
  useChatExperience,
  writeLocalChatPreferences,
  writeLocalMessageReactions,
  type ChatStorageLike,
  type InboxPeerCandidate,
  type InboxThreadItem,
  type UseChatExperienceResult,
} from '../index';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  const storage: ChatStorageLike = {
    getItem: (key) => (map.has(key) ? (map.get(key) ?? null) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return { storage, map };
}

function createMockSupabase() {
  const upserts: { table: string; payload: unknown; options: unknown }[] = [];
  const deletes: { table: string; filters: Record<string, string> }[] = [];

  const client = {
    from(table: string) {
      const filters: Record<string, string> = {};
      const deleteChain = {
        eq(col: string, val: string) {
          filters[col] = val;
          return deleteChain;
        },
        then(resolve: (val: { error: null }) => void) {
          deletes.push({ table, filters: { ...filters } });
          resolve({ error: null });
        },
      };

      return {
        select() {
          const selectChain = {
            eq() {
              return selectChain;
            },
            order: async () => ({ data: [], error: null }),
          };
          return selectChain;
        },
        upsert: async (payload: unknown, options?: unknown) => {
          upserts.push({ table, payload, options });
          return { error: null };
        },
        delete() {
          return deleteChain;
        },
      };
    },
  } as unknown as Pick<SupabaseClient, 'from'>;

  return { client, upserts, deletes };
}

function makeThread(
  overrides: Partial<InboxThreadItem> & {
    conversationId: string;
    partnerId: string;
    username: string;
    lastActivityMs: number;
  }
): InboxThreadItem {
  return {
    avatarUrl: null,
    avatarIcon: '🦊',
    presence: 'online',
    lastMessageText: 'Hey from Hyderabad!',
    lastMessageAt: new Date(overrides.lastActivityMs).toISOString(),
    unreadCount: 0,
    ...overrides,
  };
}

describe('chatExperienceUtils — pinned-first sorting, soft-delete, restrict, lock & search', () => {
  test('sorts pinned threads first (newest activity), hides soft-deleted/blocked, and silently moves restricted threads', () => {
    const threads: InboxThreadItem[] = [
      makeThread({
        conversationId: 'dm:me:older-pinned',
        partnerId: 'u-1',
        username: 'arjun',
        lastActivityMs: 1_000,
      }),
      makeThread({
        conversationId: 'dm:me:newest-unpinned',
        partnerId: 'u-2',
        username: 'priya',
        lastActivityMs: 9_000,
      }),
      makeThread({
        conversationId: 'dm:me:newer-pinned',
        partnerId: 'u-3',
        username: 'karthik',
        lastActivityMs: 5_000,
      }),
      makeThread({
        conversationId: 'dm:me:restricted',
        partnerId: 'u-4',
        username: 'sneha',
        lastActivityMs: 8_000,
      }),
      makeThread({
        conversationId: 'dm:me:deleted',
        partnerId: 'u-5',
        username: 'gone_user',
        lastActivityMs: 10_000,
      }),
    ];

    const { activeThreads, restrictedThreads } = partitionAndSortInboxThreads(
      threads,
      {
        'dm:me:older-pinned': { isPinned: true },
        'dm:me:newer-pinned': { isPinned: true },
        'dm:me:restricted': { isRestricted: true },
        'dm:me:deleted': { deletedAt: '2027-01-01T10:00:00.000Z' },
      }
    );

    expect(activeThreads.map((t) => t.conversationId)).toEqual([
      'dm:me:newer-pinned',
      'dm:me:older-pinned',
      'dm:me:newest-unpinned',
    ]);
    expect(restrictedThreads.map((t) => t.conversationId)).toEqual([
      'dm:me:restricted',
    ]);
  });

  test('masks locked chat preview text and prevents locked preview leaks during keyword search', () => {
    const secretThread = makeThread({
      conversationId: 'dm:me:locked',
      partnerId: 'u-lock',
      username: 'ananya_ai',
      lastMessageText: 'Ultra secret launch code 9942',
      lastActivityMs: 5_000,
      isLocked: true,
    });
    const openThread = makeThread({
      conversationId: 'dm:me:open',
      partnerId: 'u-open',
      username: 'rohan',
      lastMessageText: 'Chai at Niloufer at 7pm',
      lastActivityMs: 4_000,
      isLocked: false,
    });

    expect(getInboxPreviewText(secretThread)).toBe(LOCKED_CHAT_PREVIEW_TEXT);
    expect(getInboxPreviewText(openThread)).toBe('Chai at Niloufer at 7pm');

    // Searching secret message body does NOT leak locked thread; searching username finds it.
    const secretBodySearch = filterInboxThreadsAndUsers({
      threads: [secretThread, openThread],
      query: '9942',
    });
    expect(secretBodySearch.matchedThreads).toEqual([]);

    const handleSearch = filterInboxThreadsAndUsers({
      threads: [secretThread, openThread],
      users: [
        { id: 'u-open', username: 'rohan' },
        { id: 'u-new', username: 'ananya_design', bio: 'Product designer' },
      ] as InboxPeerCandidate[],
      query: 'ananya',
      currentUserId: 'u-me',
    });
    expect(handleSearch.matchedThreads.map((t) => t.partnerId)).toEqual(['u-lock']);
    expect(handleSearch.matchedUsers.map((u) => u.id)).toEqual(['u-new']);
  });

  test('aggregates message reactions (❤️ 2) and persists fallback state in localStorage', () => {
    let list = toggleMessageReactionInList([], {
      conversationId: 'dm:a:b',
      messageId: 'm1',
      userId: 'u-me',
      emoji: '❤️',
    }).nextReactions;
    list = toggleMessageReactionInList(list, {
      conversationId: 'dm:a:b',
      messageId: 'm1',
      userId: 'u-peer',
      emoji: '❤️',
    }).nextReactions;
    list = toggleMessageReactionInList(list, {
      conversationId: 'dm:a:b',
      messageId: 'm1',
      userId: 'u-peer',
      emoji: '🔥',
    }).nextReactions;

    const agg = aggregateMessageReactions(list, 'u-me');
    expect(agg.length).toBe(2);
    expect(agg[0]).toMatchObject({ emoji: '❤️', count: 2, reactedByMe: true });
    expect(formatReactionPillLabel(agg[0])).toBe('❤️ 2');
    expect(agg[1]).toMatchObject({ emoji: '🔥', count: 1, reactedByMe: false });
    expect(formatReactionPillLabel(agg[1])).toBe('🔥');

    // Corrupt storage resilience + roundtrip
    const corrupt = createMemoryStorage({
      [CHAT_PREFS_STORAGE_KEY]: '{corrupt',
      [MESSAGE_REACTIONS_STORAGE_KEY]: '{corrupt',
    });
    expect(readLocalChatPreferences(corrupt.storage)).toEqual({});
    expect(readLocalMessageReactions(corrupt.storage)).toEqual([]);

    const mem = createMemoryStorage();
    writeLocalMessageReactions(list, mem.storage);
    expect(readLocalMessageReactions(mem.storage).length).toBe(3);
    writeLocalChatPreferences(
      {
        'dm:a:b': {
          userId: 'u-me',
          conversationId: 'dm:a:b',
          isPinned: true,
          isMuted: false,
          isMarkedUnread: false,
          chatTheme: 'midnight',
          label: 'Friends',
          isRestricted: false,
          isLocked: false,
          isBlocked: false,
          deletedAt: null,
          updatedAt: '2027-01-01T12:00:00.000Z',
        },
      },
      mem.storage
    );
    expect(readLocalChatPreferences(mem.storage, 'u-me')['dm:a:b'].chatTheme).toBe(
      'midnight'
    );
  });
});

describe('UI Components — BorderlessChatInbox, Monochrome 9-Action Menu, CleanChatHeader & MessageReactionLayer', () => {
  let happyWindow: Window;
  let container: HTMLDivElement;
  let origWindow: unknown;
  let origDocument: unknown;
  let origNavigator: unknown;
  let origActFlag: unknown;

  beforeEach(() => {
    happyWindow = new Window({ url: 'http://localhost:3000' });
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

    const el = happyWindow.document.createElement('div');
    happyWindow.document.body.appendChild(el);
    container = el as unknown as HTMLDivElement;
  });

  afterEach(() => {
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

  test('ChatLongPressMenu renders all 9 actions in pure monochrome with zero red highlight classes and inline theme/delete sub-sheets', async () => {
    const sample = makeThread({
      conversationId: 'dm:me:karthik',
      partnerId: 'u-karthik',
      username: 'karthik_dev',
      lastActivityMs: 5_000,
    });

    let selectedTheme = '';
    let deletedConv = '';
    const root = createRoot(container);

    await act(async () => {
      root.render(
        h(ChatLongPressMenu as unknown as ComponentType<Record<string, unknown>>, {
          open: true,
          thread: sample,
          onClose: () => {},
          onTogglePin: () => {},
          onToggleMute: () => {},
          onToggleMarkUnread: () => {},
          onSelectTheme: (_id: string, theme: string) => {
            selectedTheme = theme;
          },
          onSelectLabel: () => {},
          onToggleRestrict: () => {},
          onToggleLockChat: () => {},
          onConfirmBlock: () => {},
          onConfirmDelete: (id: string) => {
            deletedConv = id;
          },
        }) as ReactElement
      );
    });

    const docBody = happyWindow.document.body as unknown as HTMLElement;
    const expectedActions = [
      'pin',
      'mute',
      'mark_unread',
      'chat_theme',
      'label',
      'restrict',
      'lock_chat',
      'block',
      'delete',
    ];
    for (const actionId of expectedActions) {
      expect(
        docBody.querySelector(`[data-testid="chat-menu-action-${actionId}"]`)
      ).not.toBeNull();
    }

    // Pure monochrome check on root menu (zero red/rose/danger classes)
    const menuEl = docBody.querySelector('[data-testid="chat-long-press-menu"]')!;
    expect(menuEl.outerHTML).not.toMatch(/red-|rose-|danger/);

    // Open Chat Theme sub-picker and choose obsidian_glass
    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-menu-action-chat_theme"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(CHAT_THEMES.length).toBe(6);
    const obsidianBtn = docBody.querySelector(
      '[data-testid="chat-theme-option-obsidian_glass"]'
    ) as HTMLButtonElement;
    expect(obsidianBtn).not.toBeNull();
    await act(async () => {
      obsidianBtn.click();
    });
    expect(selectedTheme).toBe('obsidian_glass');

    // Open Delete inline confirmation and verify zero red classes there too
    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-menu-action-delete"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(docBody.querySelector('[data-testid="chat-confirm-delete"]')).not.toBeNull();
    expect(menuEl.outerHTML).not.toMatch(/red-|rose-|danger/);

    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-confirm-delete-submit"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(deletedConv).toBe('dm:me:karthik');

    await act(async () => {
      root.unmount();
    });
  });

  test('CleanChatHeader contains Back + peer identity + Voice/Video call icons and ZERO Theme button', async () => {
    let voiceClicks = 0;
    let videoClicks = 0;
    const root = createRoot(container);

    await act(async () => {
      root.render(
        h(CleanChatHeader as unknown as ComponentType<Record<string, unknown>>, {
          username: 'karthik_dev',
          presence: 'online',
          label: 'Friends',
          canCall: true,
          onBack: () => {},
          onVoiceCall: () => {
            voiceClicks += 1;
          },
          onVideoCall: () => {
            videoClicks += 1;
          },
        }) as ReactElement
      );
    });

    const header = container.querySelector('[data-testid="clean-chat-header"]')!;
    expect(header).not.toBeNull();
    expect(header.textContent?.toLowerCase()).not.toContain('theme');
    expect(header.querySelector('[aria-label*="Theme" i]')).toBeNull();

    const voiceBtn = header.querySelector(
      '[aria-label="Start voice call"]'
    ) as HTMLButtonElement;
    const videoBtn = header.querySelector(
      '[aria-label="Start video call"]'
    ) as HTMLButtonElement;
    expect(voiceBtn).not.toBeNull();
    expect(videoBtn).not.toBeNull();

    await act(async () => {
      voiceBtn.click();
      videoBtn.click();
    });
    expect(voiceClicks).toBe(1);
    expect(videoClicks).toBe(1);

    await act(async () => {
      root.unmount();
    });
  });

  test('MessageReactionLayer toggles Heart (❤️) on double-click and opens 7-emoji tray on context/long-press', async () => {
    const toggled: string[] = [];
    const root = createRoot(container);

    await act(async () => {
      root.render(
        h(
          MessageReactionLayer as unknown as ComponentType<Record<string, unknown>>,
          {
            messageId: 'm-42',
            align: 'right',
            reactions: [{ emoji: '❤️', count: 2, reactedByMe: true, userIds: ['u1', 'u2'] }],
            onToggleReaction: (emoji: string) => toggled.push(emoji),
            children: h('div', null, 'Biryani tonight?'),
          }
        ) as ReactElement
      );
    });

    const target = container.querySelector(
      '[data-testid="message-bubble-target-m-42"]'
    ) as HTMLElement;
    expect(target).not.toBeNull();
    expect(
      container.querySelector('[data-testid="message-reaction-pill-m-42-❤️"]')
        ?.textContent
    ).toContain('2');

    // Double-click triggers ❤️ toggle
    await act(async () => {
      target.dispatchEvent(
        new happyWindow.MouseEvent('dblclick', { bubbles: true }) as unknown as Event
      );
    });
    expect(toggled).toEqual(['❤️']);

    // Context menu / press-and-hold opens colorful emoji tray
    await act(async () => {
      target.dispatchEvent(
        new happyWindow.MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
        }) as unknown as Event
      );
    });
    const tray = container.querySelector('[data-testid="message-reaction-tray-m-42"]');
    expect(tray).not.toBeNull();
    expect(MESSAGE_REACTION_EMOJIS.length).toBe(7);

    const fireBtn = container.querySelector(
      '[data-testid="reaction-tray-emoji-m-42-🔥"]'
    ) as HTMLButtonElement;
    await act(async () => {
      fireBtn.click();
    });
    expect(toggled).toEqual(['❤️', '🔥']);

    await act(async () => {
      root.unmount();
    });
  });

  test('BorderlessChatInbox & useChatExperience enforce zero dividers/borders, locked unlock gate, and optimistic Supabase sync', async () => {
    const mem = createMemoryStorage();
    const mockDb = createMockSupabase();
    const baseThreads: InboxThreadItem[] = [
      makeThread({
        conversationId: 'dm:me:karthik',
        partnerId: 'u-karthik',
        username: 'karthik_dev',
        lastMessageText: 'Secret message body',
        lastActivityMs: 2_000,
      }),
    ];

    let hook: UseChatExperienceResult | null = null;
    let openedPartner: string | null = null;

    function Harness() {
      const exp = useChatExperience({
        currentUserId: 'u-me',
        threads: baseThreads,
        supabaseClient: mockDb.client,
        storage: mem.storage,
        debounceMs: 0,
      });
      hook = exp;
      return h(
        BorderlessChatInbox as unknown as ComponentType<Record<string, unknown>>,
        {
          currentUsername: 'luffyxroy',
          folder: exp.inboxFolder,
          onFolderChange: exp.setInboxFolder,
          activeCount: exp.activeThreads.length,
          restrictedCount: exp.restrictedThreads.length,
          threads: exp.visibleThreads,
          matchedUsers: exp.matchedUsers,
          searchValue: exp.searchInput,
          onSearchChange: exp.setSearchInput,
          onClearSearch: exp.clearSearch,
          onSelectThread: (t: InboxThreadItem) => {
            openedPartner = t.partnerId;
          },
          onOpenLongPressMenu: () => {},
          isConversationLockedForSession: exp.isConversationLockedForSession,
          onUnlockConversation: exp.unlockConversationForSession,
          nowMs: 10_000,
        }
      );
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(h(Harness));
    });

    const list = container.querySelector(
      '[data-testid="borderless-chat-list"]'
    ) as HTMLElement;
    expect(list.className).not.toContain('divide-y');
    const row = container.querySelector(
      '[data-testid="inbox-thread-row-u-karthik"]'
    ) as HTMLButtonElement;
    expect(row.className).toContain('bg-transparent');
    expect(row.className).not.toContain('border');

    // Lock chat -> masks preview & gates opening behind monochrome unlock step
    await act(async () => {
      hook!.toggleLockChat('dm:me:karthik');
    });
    expect(
      container.querySelector('[data-testid="thread-preview-u-karthik"]')?.textContent
    ).toBe('Locked chat');

    await act(async () => {
      row.click();
    });
    expect(openedPartner).toBeNull();
    expect(
      container.querySelector('[data-testid="locked-chat-unlock-gate"]')
    ).not.toBeNull();

    await act(async () => {
      (
        container.querySelector('[data-testid="confirm-unlock-chat"]') as HTMLButtonElement
      ).click();
    });
    expect(openedPartner).toBe('u-karthik');
    expect(
      mockDb.upserts.some((u) => u.table === 'chat_thread_preferences')
    ).toBe(true);

    await act(async () => {
      root.unmount();
    });
  });
});

describe('20261230140800_chat_preferences_and_reactions.sql & hygiene checks', () => {
  test('migration is idempotent with tables, indexes, and owner RLS policies, and zero alert()/confirm() calls exist', () => {
    const sql = readFileSync(
      join(
        process.cwd(),
        'supabase/migrations/20261230140800_chat_preferences_and_reactions.sql'
      ),
      'utf8'
    );
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.chat_thread_preferences');
    expect(sql).toContain('PRIMARY KEY (user_id, conversation_id)');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.message_reactions');
    expect(sql).toContain('UNIQUE (message_id, user_id, emoji)');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS chat_thread_preferences_user_pinned_updated_idx');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS message_reactions_conversation_message_idx');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS message_reactions_message_user_idx');
    expect(sql).toContain('ALTER TABLE public.chat_thread_preferences ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY');

    for (const file of [
      'BorderlessChatInbox.tsx',
      'ChatLongPressMenu.tsx',
      'CleanChatHeader.tsx',
      'MessageReactionLayer.tsx',
      'useChatExperience.ts',
    ]) {
      const src = readFileSync(
        join(process.cwd(), 'features/chat-experience', file),
        'utf8'
      );
      expect(src).not.toMatch(/\b(?:window\.)?(?:alert|confirm)\s*\(/);
    }
    const menuSrc = readFileSync(
      join(process.cwd(), 'features/chat-experience/ChatLongPressMenu.tsx'),
      'utf8'
    );
    expect(menuSrc).not.toMatch(/red-|rose-|crimson|danger/);
  });
});
