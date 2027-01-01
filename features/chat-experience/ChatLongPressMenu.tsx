'use client';

import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Check,
  EyeOff,
  Lock,
  LockOpen,
  Mail,
  MailOpen,
  Palette,
  Pin,
  PinOff,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import {
  CHAT_LABELS,
  CHAT_THEMES,
  type ChatLabelId,
  type ChatLongPressAction,
  type ChatThemeId,
  type InboxThreadItem,
} from './types';

type MenuSubView =
  | 'root'
  | 'theme'
  | 'label'
  | 'confirm_block'
  | 'confirm_unblock'
  | 'confirm_delete';

export interface ChatLongPressMenuProps {
  open: boolean;
  thread: InboxThreadItem | null;
  onClose: () => void;
  onTogglePin: (conversationId: string) => void;
  onToggleMute: (conversationId: string) => void;
  onToggleMarkUnread: (conversationId: string) => void;
  onSelectTheme: (conversationId: string, themeId: ChatThemeId) => void;
  onSelectLabel: (conversationId: string, label: ChatLabelId | null) => void;
  onToggleRestrict: (conversationId: string) => void;
  onToggleLockChat: (conversationId: string) => void;
  onConfirmBlock: (
    conversationId: string,
    partner: { id: string; username: string }
  ) => void;
  onConfirmDelete: (conversationId: string) => void;
}

export function ChatLongPressMenu({
  open,
  thread,
  onClose,
  onTogglePin,
  onToggleMute,
  onToggleMarkUnread,
  onSelectTheme,
  onSelectLabel,
  onToggleRestrict,
  onToggleLockChat,
  onConfirmBlock,
  onConfirmDelete,
}: ChatLongPressMenuProps) {
  const [subViewState, setSubViewState] = useState<{
    conversationId: string | null;
    view: MenuSubView;
  }>({ conversationId: null, view: 'root' });

  const isVisible = Boolean(open && thread);
  const subView: MenuSubView =
    thread && subViewState.conversationId === thread.conversationId
      ? subViewState.view
      : 'root';

  const setSubView = (view: MenuSubView) => {
    setSubViewState({
      conversationId: thread?.conversationId ?? null,
      view,
    });
  };

  const handleClose = () => {
    setSubViewState({ conversationId: null, view: 'root' });
    onClose();
  };

  useBodyScrollLock(isVisible);

  useAppBackLayer({
    kind: 'chat-long-press-menu',
    active: isVisible,
    onClose: () => {
      if (subView !== 'root') {
        setSubView('root');
      } else {
        handleClose();
      }
    },
  });

  useEffect(() => {
    if (!isVisible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (subView !== 'root') {
        setSubViewState({
          conversationId: thread?.conversationId ?? null,
          view: 'root',
        });
      } else {
        setSubViewState({ conversationId: null, view: 'root' });
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, onClose, subView, thread?.conversationId]);

  if (!isVisible || !thread) return null;

  const handle = thread.username || 'member';
  const isUnread = Boolean(thread.isMarkedUnread) || thread.unreadCount > 0;

  const rootActions: {
    id: ChatLongPressAction;
    label: string;
    subtitle?: string;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'pin',
      label: thread.isPinned ? 'Unpin' : 'Pin',
      icon: thread.isPinned ? (
        <PinOff className="h-4 w-4" />
      ) : (
        <Pin className="h-4 w-4" />
      ),
      onClick: () => {
        onTogglePin(thread.conversationId);
        handleClose();
      },
    },
    {
      id: 'mute',
      label: thread.isMuted ? 'Unmute' : 'Mute',
      icon: thread.isMuted ? (
        <Bell className="h-4 w-4" />
      ) : (
        <BellOff className="h-4 w-4" />
      ),
      onClick: () => {
        onToggleMute(thread.conversationId);
        handleClose();
      },
    },
    {
      id: 'mark_unread',
      label: isUnread ? 'Mark as Read' : 'Mark as Unread',
      icon: isUnread ? (
        <MailOpen className="h-4 w-4" />
      ) : (
        <Mail className="h-4 w-4" />
      ),
      onClick: () => {
        onToggleMarkUnread(thread.conversationId);
        handleClose();
      },
    },
    {
      id: 'chat_theme',
      label: 'Chat Theme',
      subtitle:
        CHAT_THEMES.find((t) => t.id === (thread.chatTheme ?? 'default'))
          ?.label ?? 'Default OLED',
      icon: <Palette className="h-4 w-4" />,
      onClick: () => setSubView('theme'),
    },
    {
      id: 'label',
      label: 'Label',
      subtitle: thread.label ?? 'None',
      icon: <Tag className="h-4 w-4" />,
      onClick: () => setSubView('label'),
    },
    {
      id: 'restrict',
      label: thread.isRestricted ? 'Unrestrict' : 'Restrict',
      icon: <EyeOff className="h-4 w-4" />,
      onClick: () => {
        onToggleRestrict(thread.conversationId);
        handleClose();
      },
    },
    {
      id: 'lock_chat',
      label: thread.isLocked ? 'Unlock Chat' : 'Lock Chat',
      icon: thread.isLocked ? (
        <LockOpen className="h-4 w-4" />
      ) : (
        <Lock className="h-4 w-4" />
      ),
      onClick: () => {
        onToggleLockChat(thread.conversationId);
        handleClose();
      },
    },
    {
      id: 'block',
      label: thread.isBlocked ? 'Unblock' : 'Block',
      icon: <Ban className="h-4 w-4" />,
      onClick: () => {
        setSubView(thread.isBlocked ? 'confirm_unblock' : 'confirm_block');
      },
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: <Trash2 className="h-4 w-4" />,
      onClick: () => setSubView('confirm_delete'),
    },
  ];

  const dialogNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chat options for @${handle}`}
      data-testid="chat-long-press-menu"
      onClick={handleClose}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[86dvh] w-full max-w-sm overflow-y-auto rounded-3xl border border-zinc-800/80 bg-[#111113]/96 text-zinc-100 shadow-2xl backdrop-blur-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            {subView !== 'root' && (
              <button
                type="button"
                aria-label="Back to chat menu"
                onClick={() => setSubView('root')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800/70 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <p className="truncate text-sm font-bold text-white">@{handle}</p>
          </div>
          <button
            type="button"
            aria-label="Close chat menu"
            data-testid="chat-menu-close"
            onClick={handleClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800/70 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Root 9 Monochrome Actions */}
        {subView === 'root' && (
          <div className="px-2 pb-2.5">
            {rootActions.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`chat-menu-action-${item.id}`}
                onClick={item.onClick}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium text-zinc-100 transition hover:bg-zinc-800/75 active:bg-zinc-800 cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <span className="text-zinc-300">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {item.subtitle && (
                  <span className="text-xs text-zinc-400">{item.subtitle}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Inline Sub-Picker: Chat Theme */}
        {subView === 'theme' && (
          <div
            data-testid="chat-theme-subpicker"
            className="px-2.5 pb-3 space-y-1"
          >
            {CHAT_THEMES.map((theme) => {
              const selected = (thread.chatTheme ?? 'default') === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  data-testid={`chat-theme-option-${theme.id}`}
                  onClick={() => {
                    onSelectTheme(thread.conversationId, theme.id);
                    handleClose();
                  }}
                  className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-zinc-800/75 cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: theme.swatchColor }}
                      className="h-6 w-6 shrink-0 rounded-full border border-zinc-700"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-zinc-100">
                        {theme.label}
                      </span>
                      <span className="block text-[11px] text-zinc-400">
                        {theme.description}
                      </span>
                    </span>
                  </span>
                  {selected && <Check className="h-4 w-4 text-white" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Inline Sub-Picker: Label */}
        {subView === 'label' && (
          <div
            data-testid="chat-label-subpicker"
            className="px-2.5 pb-3 space-y-1"
          >
            {CHAT_LABELS.map((labelOption) => {
              const selected = thread.label === labelOption;
              return (
                <button
                  key={labelOption}
                  type="button"
                  data-testid={`chat-label-option-${labelOption.toLowerCase()}`}
                  onClick={() => {
                    onSelectLabel(thread.conversationId, labelOption);
                    handleClose();
                  }}
                  className="flex min-h-[42px] w-full items-center justify-between rounded-2xl px-3.5 py-2 text-left text-sm font-medium text-zinc-100 transition hover:bg-zinc-800/75 cursor-pointer"
                >
                  <span>{labelOption}</span>
                  {selected && <Check className="h-4 w-4 text-white" />}
                </button>
              );
            })}
            <button
              type="button"
              data-testid="chat-label-option-clear"
              onClick={() => {
                onSelectLabel(thread.conversationId, null);
                handleClose();
              }}
              className="flex min-h-[42px] w-full items-center justify-between rounded-2xl px-3.5 py-2 text-left text-sm font-medium text-zinc-400 transition hover:bg-zinc-800/75 hover:text-zinc-100 cursor-pointer"
            >
              <span>Clear label</span>
              {!thread.label && <Check className="h-4 w-4 text-zinc-300" />}
            </button>
          </div>
        )}

        {/* Inline Monochrome Confirmation: Block */}
        {subView === 'confirm_block' && (
          <div
            data-testid="chat-confirm-block"
            className="px-4 pb-4 pt-1 space-y-3.5"
          >
            <p className="text-xs leading-relaxed text-zinc-300">
              Block @{handle}? They will not be able to message or call you.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubView('root')}
                className="min-h-[38px] rounded-full border border-zinc-700 bg-zinc-900 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="chat-confirm-block-submit"
                onClick={() => {
                  onConfirmBlock(thread.conversationId, {
                    id: thread.partnerId,
                    username: handle,
                  });
                  handleClose();
                }}
                className="min-h-[38px] rounded-full bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200 cursor-pointer"
              >
                Block @{handle}
              </button>
            </div>
          </div>
        )}

        {/* Inline Monochrome Confirmation: Unblock */}
        {subView === 'confirm_unblock' && (
          <div
            data-testid="chat-confirm-unblock"
            className="px-4 pb-4 pt-1 space-y-3.5"
          >
            <p className="text-xs leading-relaxed text-zinc-300">
              Unblock @{handle}? You will be able to message and call each other
              again.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubView('root')}
                className="min-h-[38px] rounded-full border border-zinc-700 bg-zinc-900 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="chat-confirm-unblock-submit"
                onClick={() => {
                  onConfirmBlock(thread.conversationId, {
                    id: thread.partnerId,
                    username: handle,
                  });
                  handleClose();
                }}
                className="min-h-[38px] rounded-full bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200 cursor-pointer"
              >
                Unblock @{handle}
              </button>
            </div>
          </div>
        )}

        {/* Inline Monochrome Confirmation: Delete (Zero red classes) */}
        {subView === 'confirm_delete' && (
          <div
            data-testid="chat-confirm-delete"
            className="px-4 pb-4 pt-1 space-y-3.5"
          >
            <p className="text-xs leading-relaxed text-zinc-300">
              Delete conversation with @{handle} from your inbox? This hides it
              on your account without notifying them.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubView('root')}
                className="min-h-[38px] rounded-full border border-zinc-700 bg-zinc-900 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="chat-confirm-delete-submit"
                onClick={() => {
                  onConfirmDelete(thread.conversationId);
                  handleClose();
                }}
                className="min-h-[38px] rounded-full bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200 cursor-pointer"
              >
                Delete Chat
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(dialogNode, document.body);
  }
  return dialogNode;
}
