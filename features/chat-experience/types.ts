import type { CSSProperties } from 'react';

export const CHAT_PREFS_STORAGE_KEY = 'citycircle_chat_prefs_v1';
export const MESSAGE_REACTIONS_STORAGE_KEY = 'citycircle_msg_reactions_v1';

export type ChatThemeId =
  | 'default'
  | 'midnight'
  | 'obsidian_glass'
  | 'warm_charcoal'
  | 'deep_cobalt'
  | 'paper_mono';

export interface ChatThemeMeta {
  id: ChatThemeId;
  label: string;
  description: string;
  backdropStyle?: CSSProperties;
  swatchColor: string;
}

export const CHAT_THEMES: readonly ChatThemeMeta[] = [
  {
    id: 'default',
    label: 'Default OLED',
    description: 'Pure system monochrome backdrop',
    swatchColor: '#000000',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    description: 'Deep slate-black ambient tone',
    backdropStyle: {
      backgroundImage:
        'radial-gradient(circle at 80% 10%, rgba(39, 39, 42, 0.36), transparent 65%)',
    },
    swatchColor: '#121318',
  },
  {
    id: 'obsidian_glass',
    label: 'Obsidian Glass',
    description: 'Soft frosted graphite sheen',
    backdropStyle: {
      backgroundImage:
        'linear-gradient(180deg, rgba(24, 24, 27, 0.42) 0%, rgba(9, 9, 11, 0.18) 100%)',
    },
    swatchColor: '#18181b',
  },
  {
    id: 'warm_charcoal',
    label: 'Warm Charcoal',
    description: 'Subtle stone-charcoal gradient',
    backdropStyle: {
      backgroundImage:
        'radial-gradient(circle at 20% 0%, rgba(68, 64, 60, 0.28), transparent 70%)',
    },
    swatchColor: '#292524',
  },
  {
    id: 'deep_cobalt',
    label: 'Deep Cobalt',
    description: 'Muted midnight-navy undertone',
    backdropStyle: {
      backgroundImage:
        'radial-gradient(circle at 85% 15%, rgba(30, 58, 138, 0.24), transparent 68%)',
    },
    swatchColor: '#172554',
  },
  {
    id: 'paper_mono',
    label: 'Paper Mono',
    description: 'Crisp high-contrast editorial tone',
    backdropStyle: {
      backgroundImage:
        'linear-gradient(180deg, rgba(161, 161, 170, 0.12) 0%, transparent 100%)',
    },
    swatchColor: '#52525b',
  },
] as const;

export type ChatLabelId = 'Friends' | 'Work' | 'Circle' | 'Important';

export const CHAT_LABELS: readonly ChatLabelId[] = [
  'Friends',
  'Work',
  'Circle',
  'Important',
] as const;

export const MESSAGE_REACTION_EMOJIS = [
  '❤️',
  '😂',
  '😮',
  '😢',
  '🔥',
  '👍',
  '🙏',
] as const;

export const DOUBLE_TAP_HEART_EMOJI = '❤️';

export type ChatLongPressAction =
  | 'pin'
  | 'mute'
  | 'mark_unread'
  | 'chat_theme'
  | 'label'
  | 'restrict'
  | 'lock_chat'
  | 'block'
  | 'delete';

export interface ChatThreadPreference {
  userId: string;
  conversationId: string;
  isPinned: boolean;
  isMuted: boolean;
  isMarkedUnread: boolean;
  chatTheme: ChatThemeId;
  label: ChatLabelId | null;
  isRestricted: boolean;
  isLocked: boolean;
  isBlocked: boolean;
  deletedAt: string | null;
  updatedAt: string;
}

export interface MessageReaction {
  id: string;
  conversationId: string;
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: string;
}

export interface AggregatedMessageReaction {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  userIds: string[];
}

export interface InboxPeerCandidate {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  avatarIcon?: string | null;
  presence?: 'online' | 'away' | 'offline';
  bio?: string | null;
}

export interface InboxThreadItem {
  conversationId: string;
  partnerId: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  avatarIcon?: string | null;
  presence?: 'online' | 'away' | 'offline';
  lastMessageText: string;
  lastMessageAt: string | null;
  lastActivityMs: number;
  unreadCount: number;
  isIncomingRequest?: boolean;
  isPinned?: boolean;
  isMuted?: boolean;
  isMarkedUnread?: boolean;
  chatTheme?: ChatThemeId;
  label?: ChatLabelId | null;
  isRestricted?: boolean;
  isLocked?: boolean;
  isBlocked?: boolean;
  deletedAt?: string | null;
}

export interface ChatStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}
