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
  CHAT_SEARCH_DEBOUNCE_MS,
  CHAT_THEMES,
  ChatLongPressMenu,
  CleanChatHeader,
  DOUBLE_TAP_HEART_EMOJI,
  DOUBLE_TAP_WINDOW_MS,
  LOCKED_CHAT_PREVIEW_TEXT,
  LONG_PRESS_DURATION_MS,
  LONG_PRESS_MOVE_THRESHOLD_PX,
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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

  test('exposes Section 11 timing constants and toggles reactions cleanly on add and remove', () => {
    expect(CHAT_SEARCH_DEBOUNCE_MS).toBe(220);
    expect(LONG_PRESS_DURATION_MS).toBe(420);
    expect(LONG_PRESS_MOVE_THRESHOLD_PX).toBe(10);
    expect(DOUBLE_TAP_WINDOW_MS).toBe(300);
    expect(DOUBLE_TAP_HEART_EMOJI).toBe('❤️');
    expect(MESSAGE_REACTION_EMOJIS).toEqual([
      '❤️',
      '😂',
      '😮',
      '😢',
      '🔥',
      '👍',
      '🙏',
    ]);

    const added = toggleMessageReactionInList([], {
      conversationId: 'dm:a:b',
      messageId: 'm-toggle',
      userId: 'u-me',
      emoji: '❤️',
    });
    expect(added.action).toBe('added');
    expect(added.nextReactions).toHaveLength(1);

    const removed = toggleMessageReactionInList(added.nextReactions, {
      conversationId: 'dm:a:b',
      messageId: 'm-toggle',
      userId: 'u-me',
      emoji: '❤️',
    });
    expect(removed.action).toBe('removed');
    expect(removed.nextReactions).toEqual([]);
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

  test('ChatLongPressMenu provides all 5 label choices and inline monochrome Block/Unblock confirmations', async () => {
    const sample = makeThread({
      conversationId: 'dm:me:karthik',
      partnerId: 'u-karthik',
      username: 'karthik_dev',
      lastActivityMs: 5_000,
    });
    let chosenLabel: string | null | undefined;
    let blocked: { conversationId: string; partnerId: string; username: string } | null =
      null;
    const root = createRoot(container);

    const renderMenu = async (thread: InboxThreadItem) => {
      await act(async () => {
        root.render(
          h(ChatLongPressMenu as unknown as ComponentType<Record<string, unknown>>, {
            open: true,
            thread,
            onClose: () => {},
            onTogglePin: () => {},
            onToggleMute: () => {},
            onToggleMarkUnread: () => {},
            onSelectTheme: () => {},
            onSelectLabel: (_id: string, label: string | null) => {
              chosenLabel = label;
            },
            onToggleRestrict: () => {},
            onToggleLockChat: () => {},
            onConfirmBlock: (
              conversationId: string,
              partner: { id: string; username: string }
            ) => {
              blocked = {
                conversationId,
                partnerId: partner.id,
                username: partner.username,
              };
            },
            onConfirmDelete: () => {},
          }) as ReactElement
        );
      });
    };

    await renderMenu(sample);
    const docBody = happyWindow.document.body as unknown as HTMLElement;

    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-menu-action-label"]'
        ) as HTMLButtonElement
      ).click();
    });
    for (const labelId of ['friends', 'work', 'circle', 'important', 'clear']) {
      expect(
        docBody.querySelector(`[data-testid="chat-label-option-${labelId}"]`)
      ).not.toBeNull();
    }
    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-label-option-work"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(chosenLabel).toBe('Work');

    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-menu-action-block"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(
      docBody.querySelector('[data-testid="chat-confirm-block"]')
    ).not.toBeNull();
    expect(
      docBody.querySelector('[data-testid="chat-long-press-menu"]')?.outerHTML
    ).not.toMatch(/red-|rose-|danger/);

    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-confirm-block-submit"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(blocked).toEqual({
      conversationId: 'dm:me:karthik',
      partnerId: 'u-karthik',
      username: 'karthik_dev',
    });

    // Unblocking also requires an inline monochrome confirmation step.
    blocked = null;
    await renderMenu({ ...sample, isBlocked: true });
    const unblockAction = docBody.querySelector(
      '[data-testid="chat-menu-action-block"]'
    ) as HTMLButtonElement;
    expect(unblockAction.textContent).toContain('Unblock');
    await act(async () => {
      unblockAction.click();
    });
    expect(
      docBody.querySelector('[data-testid="chat-confirm-unblock"]')
    ).not.toBeNull();
    expect(
      docBody.querySelector('[data-testid="chat-long-press-menu"]')?.outerHTML
    ).not.toMatch(/red-|rose-|danger/);
    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-confirm-unblock-submit"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(blocked).toEqual({
      conversationId: 'dm:me:karthik',
      partnerId: 'u-karthik',
      username: 'karthik_dev',
    });

    await act(async () => {
      root.unmount();
    });
  });

  test('ChatLongPressMenu closes subviews on Escape and dismisses on Escape or backdrop click', async () => {
    const sample = makeThread({
      conversationId: 'dm:me:karthik',
      partnerId: 'u-karthik',
      username: 'karthik_dev',
      lastActivityMs: 5_000,
    });
    let closeCount = 0;
    const root = createRoot(container);

    await act(async () => {
      root.render(
        h(ChatLongPressMenu as unknown as ComponentType<Record<string, unknown>>, {
          open: true,
          thread: sample,
          onClose: () => {
            closeCount += 1;
          },
          onTogglePin: () => {},
          onToggleMute: () => {},
          onToggleMarkUnread: () => {},
          onSelectTheme: () => {},
          onSelectLabel: () => {},
          onToggleRestrict: () => {},
          onToggleLockChat: () => {},
          onConfirmBlock: () => {},
          onConfirmDelete: () => {},
        }) as ReactElement
      );
    });

    const docBody = happyWindow.document.body as unknown as HTMLElement;
    const pressEscape = async () => {
      await act(async () => {
        happyWindow.dispatchEvent(
          new happyWindow.KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
          }) as unknown as Parameters<typeof happyWindow.dispatchEvent>[0]
        );
      });
    };

    await act(async () => {
      (
        docBody.querySelector(
          '[data-testid="chat-menu-action-chat_theme"]'
        ) as HTMLButtonElement
      ).click();
    });
    expect(
      docBody.querySelector('[data-testid="chat-theme-subpicker"]')
    ).not.toBeNull();

    // Escape from a subview returns to root without closing the dialog.
    await pressEscape();
    expect(docBody.querySelector('[data-testid="chat-theme-subpicker"]')).toBeNull();
    expect(docBody.querySelector('[data-testid="chat-theme-option-default"]')).toBeNull();
    expect(docBody.querySelector('[data-testid="chat-menu-action-pin"]')).not.toBeNull();
    expect(closeCount).toBe(0);

    // Escape at root closes the menu.
    await pressEscape();
    expect(closeCount).toBe(1);

    // Backdrop click also closes the menu.
    await act(async () => {
      (
        docBody.querySelector('[data-testid="chat-long-press-menu"]') as HTMLElement
      ).click();
    });
    expect(closeCount).toBe(2);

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
    expect(
      header.querySelector('[data-testid="clean-chat-back"]')
    ).not.toBeNull();
    expect(header.textContent).toContain('@karthik_dev');
    expect(header.textContent).toContain('Active now');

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
    const layer = container.querySelector(
      '[data-testid="message-reaction-layer-m-42"]'
    ) as HTMLElement;
    expect(target).not.toBeNull();
    expect(layer.className).toContain('w-fit');
    expect(layer.className).toContain('max-w-[82%]');
    expect(target.className).toContain('w-fit');
    expect(target.className).toContain('max-w-full');
    expect(target.className).toContain('items-end');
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

    // Reaction pill text is exactly "❤️ 2" when count > 1.
    expect(
      container.querySelector('[data-testid="message-reaction-pill-m-42-❤️"]')
        ?.textContent
    ).toBe('❤️ 2');

    await act(async () => {
      root.unmount();
    });
  });

  test('MessageReactionLayer opens the tray after a 420ms press-and-hold and cancels on >10px movement', async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(
        h(
          MessageReactionLayer as unknown as ComponentType<Record<string, unknown>>,
          {
            messageId: 'm-hold',
            align: 'left',
            reactions: [],
            onToggleReaction: () => {},
            children: h('div', null, 'Hold me'),
          }
        ) as ReactElement
      );
    });

    const target = container.querySelector(
      '[data-testid="message-bubble-target-m-hold"]'
    ) as HTMLElement;
    const pointer = (type: string, clientX: number, clientY: number) =>
      new happyWindow.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX,
        clientY,
      }) as unknown as Event;

    await act(async () => {
      target.dispatchEvent(pointer('pointerdown', 10, 10));
    });
    expect(
      container.querySelector('[data-testid="message-reaction-tray-m-hold"]')
    ).toBeNull();

    await act(async () => {
      await wait(460);
    });
    expect(
      container.querySelector('[data-testid="message-reaction-tray-m-hold"]')
    ).not.toBeNull();

    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
        }) as unknown as Parameters<typeof happyWindow.dispatchEvent>[0]
      );
    });
    expect(
      container.querySelector('[data-testid="message-reaction-tray-m-hold"]')
    ).toBeNull();

    // Movement beyond 10px cancels the pending long press.
    await act(async () => {
      target.dispatchEvent(pointer('pointerdown', 10, 10));
      target.dispatchEvent(pointer('pointermove', 28, 10));
      target.dispatchEvent(pointer('pointerup', 28, 10));
    });
    await act(async () => {
      await wait(460);
    });
    expect(
      container.querySelector('[data-testid="message-reaction-tray-m-hold"]')
    ).toBeNull();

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

    const activeTab = container.querySelector(
      '[data-testid="chat-folder-active"]'
    );
    const restrictedTab = container.querySelector(
      '[data-testid="chat-folder-restricted"]'
    );
    expect(activeTab?.textContent).toContain('Active');
    expect(restrictedTab?.textContent).toContain('Restricted & Requests');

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

  test('BorderlessChatInbox opens the menu on 420ms hold or right-click and cancels hold on >10px movement', async () => {
    const sample = makeThread({
      conversationId: 'dm:me:karthik',
      partnerId: 'u-karthik',
      username: 'karthik_dev',
      lastActivityMs: 2_000,
    });
    const openedMenus: string[] = [];
    const selectedPartners: string[] = [];
    const root = createRoot(container);

    await act(async () => {
      root.render(
        h(BorderlessChatInbox as unknown as ComponentType<Record<string, unknown>>, {
          currentUsername: 'luffyxroy',
          folder: 'active',
          onFolderChange: () => {},
          activeCount: 1,
          restrictedCount: 0,
          threads: [sample],
          matchedUsers: [],
          searchValue: '',
          onSearchChange: () => {},
          onClearSearch: () => {},
          onSelectThread: (thread: InboxThreadItem) => {
            selectedPartners.push(thread.partnerId);
          },
          onOpenLongPressMenu: (thread: InboxThreadItem) => {
            openedMenus.push(thread.conversationId);
          },
          nowMs: 10_000,
        }) as ReactElement
      );
    });

    const row = container.querySelector(
      '[data-testid="inbox-thread-row-u-karthik"]'
    ) as HTMLButtonElement;
    const pointer = (type: string, clientX: number, clientY: number) =>
      new happyWindow.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX,
        clientY,
      }) as unknown as Event;

    await act(async () => {
      row.dispatchEvent(pointer('pointerdown', 10, 10));
    });
    expect(openedMenus).toEqual([]);
    await act(async () => {
      await wait(440);
    });
    expect(openedMenus).toEqual(['dm:me:karthik']);

    // The click synthesized after a long press is suppressed.
    await act(async () => {
      row.dispatchEvent(pointer('pointerup', 10, 10));
      row.click();
    });
    expect(selectedPartners).toEqual([]);

    // Movement beyond 10px cancels the pending hold.
    await act(async () => {
      row.dispatchEvent(pointer('pointerdown', 10, 10));
      row.dispatchEvent(pointer('pointermove', 26, 10));
      row.dispatchEvent(pointer('pointerup', 26, 10));
    });
    await act(async () => {
      await wait(440);
    });
    expect(openedMenus).toHaveLength(1);

    // Desktop right-click opens the same menu immediately.
    await act(async () => {
      row.dispatchEvent(
        new happyWindow.MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
        }) as unknown as Event
      );
    });
    expect(openedMenus).toHaveLength(2);

    // Normal tap still opens the conversation.
    await act(async () => {
      row.click();
    });
    expect(selectedPartners).toEqual(['u-karthik']);

    await act(async () => {
      root.unmount();
    });
  });

  test('useChatExperience does not mark incoming message requests as read before acceptance', async () => {
    const mem = createMemoryStorage();
    const requestThread = makeThread({
      conversationId: 'dm:u-me:u-requester',
      partnerId: 'u-requester',
      username: 'requester',
      lastActivityMs: 4_000,
      unreadCount: 1,
      isIncomingRequest: true,
    });
    let hook: UseChatExperienceResult | null = null;
    let readCallbacks = 0;

    function Harness() {
      const exp = useChatExperience({
        currentUserId: 'u-me',
        threads: [requestThread],
        storage: mem.storage,
        onMarkConversationRead: () => {
          readCallbacks += 1;
        },
      });
      hook = exp;
      return h('div');
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(h(Harness));
    });
    expect(hook!.restrictedThreads).toHaveLength(1);
    expect(hook!.activeThreads).toEqual([]);

    await act(async () => {
      hook!.toggleMarkUnread(requestThread.conversationId);
    });
    expect(readCallbacks).toBe(0);

    await act(async () => {
      hook!.clearMarkedUnread(requestThread.conversationId);
    });
    expect(readCallbacks).toBe(0);
    // Request threads are still separated from Active and never marked read remotely.
    expect(hook!.restrictedThreads).toHaveLength(1);

    await act(async () => {
      root.unmount();
    });
  });

  test('useChatExperience handles debounced inbox/user search, unread/read toggle, silent restrict, lock gate, menu preprocessing, and reaction fallback persistence', async () => {
    const mem = createMemoryStorage();
    const mockDb = createMockSupabase();
    const baseThreads: InboxThreadItem[] = [
      makeThread({
        conversationId: 'dm:u-me:u-priya',
        partnerId: 'u-priya',
        username: 'priya',
        lastMessageText: 'Hello from Hyderabad',
        lastActivityMs: 3_000,
        unreadCount: 2,
      }),
      makeThread({
        conversationId: 'dm:u-me:u-arjun',
        partnerId: 'u-arjun',
        username: 'arjun',
        lastMessageText: 'Ride this weekend?',
        lastActivityMs: 5_000,
      }),
    ];
    const blockedSet = new Set<string>();
    const notifications: string[] = [];
    const readTargets: string[] = [];
    let blockedPartner: { id: string; username: string } | null = null;
    let hook: UseChatExperienceResult | null = null;

    function Harness() {
      const exp = useChatExperience({
        currentUserId: 'u-me',
        threads: baseThreads,
        users: [
          {
            id: 'u-new',
            username: 'newfriend',
            displayName: 'New Friend',
            bio: 'Designer in Hyderabad',
          },
        ],
        blockedUserIds: blockedSet,
        supabaseClient: mockDb.client,
        storage: mem.storage,
        onBlockPeer: (partnerId, username) => {
          blockedPartner = { id: partnerId, username };
        },
        onMarkConversationRead: (conversationId) => {
          readTargets.push(conversationId);
        },
        onNotify: (message) => {
          notifications.push(message);
        },
      });
      hook = exp;
      return h('div', { 'data-testid': 'chat-hook-harness' });
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(h(Harness));
      await Promise.resolve();
    });

    expect(hook!.activeThreads.map((t) => t.partnerId)).toEqual([
      'u-arjun',
      'u-priya',
    ]);
    expect(hook!.activeThreads[1].unreadCount).toBe(2);

    // Debounced search surfaces matching CityCircle users (and filters threads).
    await act(async () => {
      hook!.setSearchInput('newfr');
    });
    expect(hook!.matchedUsers).toEqual([]);
    await act(async () => {
      await wait(250);
    });
    expect(hook!.debouncedSearchQuery).toBe('newfr');
    expect(hook!.matchedUsers.map((u) => u.id)).toEqual(['u-new']);
    expect(hook!.visibleThreads).toEqual([]);

    await act(async () => {
      hook!.clearSearch();
    });
    expect(hook!.searchInput).toBe('');
    expect(hook!.visibleThreads).toHaveLength(2);

    // Mark as Read clears actual unread counts + invokes read callback.
    const priyaConv = 'dm:u-me:u-priya';
    await act(async () => {
      hook!.toggleMarkUnread(priyaConv);
    });
    expect(readTargets).toEqual([priyaConv]);
    let priyaItem = hook!.activeThreads.find(
      (t) => t.conversationId === priyaConv
    );
    expect(priyaItem?.unreadCount).toBe(0);
    expect(priyaItem?.isMarkedUnread).toBe(false);

    // Mark as Unread sets flag + unread dot; clearMarkedUnread clears it.
    await act(async () => {
      hook!.toggleMarkUnread(priyaConv);
    });
    priyaItem = hook!.activeThreads.find((t) => t.conversationId === priyaConv);
    expect(priyaItem?.isMarkedUnread).toBe(true);
    expect(priyaItem?.unreadCount).toBe(0);
    await act(async () => {
      hook!.clearMarkedUnread(priyaConv);
    });
    priyaItem = hook!.activeThreads.find((t) => t.conversationId === priyaConv);
    expect(priyaItem?.isMarkedUnread).toBe(false);

    // Restrict silently moves Arjun out of Active into Restricted/Requests.
    const arjunConv = 'dm:u-me:u-arjun';
    await act(async () => {
      hook!.toggleRestrict(arjunConv);
    });
    expect(hook!.activeThreads.map((t) => t.conversationId)).toEqual([
      priyaConv,
    ]);
    expect(hook!.restrictedThreads.map((t) => t.conversationId)).toEqual([
      arjunConv,
    ]);
    expect(notifications).toEqual([]);

    // Per-chat theme + label updates.
    await act(async () => {
      hook!.setChatTheme(priyaConv, 'deep_cobalt');
      hook!.setChatLabel(priyaConv, 'Work');
    });
    expect(hook!.getChatTheme(priyaConv).id).toBe('deep_cobalt');
    expect(hook!.getThreadPreference(priyaConv).label).toBe('Work');

    // Lock chat requires session unlock before opening.
    await act(async () => {
      hook!.toggleLockChat(priyaConv);
    });
    expect(hook!.isConversationLockedForSession(priyaConv)).toBe(true);
    await act(async () => {
      hook!.unlockConversationForSession(priyaConv);
    });
    expect(hook!.isConversationLockedForSession(priyaConv)).toBe(false);

    // Reaction add/remove toggles optimistically and persists to localStorage + Supabase.
    await act(async () => {
      hook!.toggleMessageReaction(priyaConv, 'm-1', '🔥');
      await Promise.resolve();
    });
    expect(hook!.reactions).toHaveLength(1);
    expect(readLocalMessageReactions(mem.storage)).toHaveLength(1);
    expect(
      mockDb.upserts.some((u) => u.table === 'message_reactions')
    ).toBe(true);

    await act(async () => {
      hook!.toggleDoubleTapHeart(priyaConv, 'm-1');
      await Promise.resolve();
    });
    expect(hook!.getMessageReactions('m-1').map((r) => r.emoji)).toEqual([
      '❤️',
      '🔥',
    ]);

    await act(async () => {
      hook!.toggleMessageReaction(priyaConv, 'm-1', '🔥');
      await Promise.resolve();
    });
    expect(hook!.getMessageReactions('m-1').map((r) => r.emoji)).toEqual([
      '❤️',
    ]);
    expect(
      mockDb.deletes.some((d) => d.table === 'message_reactions')
    ).toBe(true);
    expect(readLocalMessageReactions(mem.storage)).toHaveLength(1);

    // Block fires callback and hides thread; soft-delete hides without notifying.
    await act(async () => {
      hook!.toggleBlockChat(arjunConv, { id: 'u-arjun', username: 'arjun' });
    });
    expect(blockedPartner).toEqual({ id: 'u-arjun', username: 'arjun' });
    expect(hook!.restrictedThreads).toEqual([]);

    await act(async () => {
      hook!.softDeleteChat(priyaConv);
    });
    expect(hook!.activeThreads).toEqual([]);
    const persisted = readLocalChatPreferences(mem.storage, 'u-me');
    expect(persisted[priyaConv]?.deletedAt).toBeTruthy();
    expect(persisted[priyaConv]?.chatTheme).toBe('deep_cobalt');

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
    for (const policyName of [
      'chat_thread_preferences_select_own',
      'chat_thread_preferences_insert_own',
      'chat_thread_preferences_update_own',
      'chat_thread_preferences_delete_own',
      'message_reactions_select_authenticated',
      'message_reactions_insert_own',
      'message_reactions_delete_own',
    ]) {
      expect(sql).toContain(`CREATE POLICY "${policyName}"`);
    }
    expect(sql).not.toContain('CREATE POLICY "message_reactions_update_own"');
    expect(sql).toContain('DROP POLICY IF EXISTS "message_reactions_update_own"');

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
