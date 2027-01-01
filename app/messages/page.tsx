'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, X } from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import ThemeToggle from '@/components/ThemeToggle';
import MessagesView from '@/components/MessagesView';
import { MessagesSkeleton } from '@/components/Skeletons';
import {
  CallOverlay,
  ChatCallsProvider,
  IncomingCallBanner,
} from '@/features/chat-calls';
import {
  LiveThemeCanvas,
  LiveThemeProvider,
  useLiveTheme,
  useLiveThemeColorScheme,
} from '@/features/live-themes';
import { isProfileComplete } from '@/lib/auth-providers';
import { mergeMessages, upsertMessage } from '@/lib/message-sync';
import {
  isPreviewShellAllowed,
  LOCAL_PREVIEW_FOLLOWS,
  LOCAL_PREVIEW_MESSAGES,
  LOCAL_PREVIEW_PEERS,
  LOCAL_PREVIEW_PROFILE,
} from '@/lib/preview-fixtures';
import { supabase } from '@/lib/supabase';
import { useMessageRealtimeSync } from '@/lib/use-message-sync';
import type {
  Follow,
  Message,
  Profile,
  PublicProfile,
} from '@/lib/types';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export default function StandaloneMessagesPage() {
  return (
    <LiveThemeProvider>
      <StandaloneMessagesPageShell />
    </LiveThemeProvider>
  );
}

function StandaloneMessagesPageShell() {
  const router = useRouter();
  const liveTheme = useLiveTheme();
  const liveThemeColorScheme = useLiveThemeColorScheme();
  const liveThemeActive = liveTheme.isActive;

  const [loading, setLoading] = useState(true);
  const [isLocalPreview, setIsLocalPreview] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [follows, setFollows] = useState<Follow[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(() => 1798300000000);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useMessageRealtimeSync({
    userId: profile?.id ?? '',
    enabled: Boolean(profile) && !isLocalPreview && !profile?.is_suspended,
    pollingActive: true,
    setMessages,
  });

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  useEffect(() => {
    const updateClock = () => setNowMs(Date.now());
    const timeout = window.setTimeout(updateClock, 0);
    const interval = window.setInterval(updateClock, 30000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, []);

  const loadMessagesData = useCallback(async (uid: string) => {
    const [meRes, profilesRes, msgsRes, followsRes, blocksRes] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
        supabase.from('public_profiles').select('*'),
        supabase
          .from('messages')
          .select('*')
          .or(`sender_id.eq.${uid},recipient_id.eq.${uid}`)
          .order('created_at', { ascending: true }),
        supabase
          .from('follows')
          .select('*')
          .or(`follower_id.eq.${uid},following_id.eq.${uid}`),
        supabase.from('blocks').select('*').eq('blocker_id', uid),
      ]);

    const me = (meRes.data as Profile | null) ?? null;
    if (!me || !isProfileComplete(me)) {
      router.replace('/signup?onboarding=1');
      return;
    }
    if (me.is_suspended) {
      router.replace('/');
      return;
    }

    setProfile(me);
    if (profilesRes.data) {
      setPublicProfiles(profilesRes.data as PublicProfile[]);
    }
    if (msgsRes.data) {
      setMessages((prev) => mergeMessages(prev, msgsRes.data as Message[]));
    }
    if (followsRes.data) {
      setFollows(followsRes.data as Follow[]);
    }
    if (blocksRes.data) {
      setBlockedIds(
        (blocksRes.data as { blocked_id: string }[]).map((b) => b.blocked_id)
      );
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    let active = true;
    const wantsPreview = isPreviewShellAllowed(
      window.location.hostname,
      window.location.search
    );

    if (wantsPreview) {
      const timer = window.setTimeout(() => {
        if (!active) return;
        setIsLocalPreview(true);
        setProfile(LOCAL_PREVIEW_PROFILE);
        setPublicProfiles([LOCAL_PREVIEW_PROFILE, ...LOCAL_PREVIEW_PEERS]);
        setFollows(LOCAL_PREVIEW_FOLLOWS);
        setMessages(LOCAL_PREVIEW_MESSAGES);
        setLoading(false);
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (!session?.user) {
        router.replace('/signup?mode=login&next=%2Fmessages');
        return;
      }
      void loadMessagesData(session.user.id);
    });

    return () => {
      active = false;
    };
  }, [loadMessagesData, router]);

  useEffect(() => {
    if (!profile || isLocalPreview) return;
    const uid = profile.id;
    const ch = supabase
      .channel('hydcircle-standalone-messages')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'follows' },
        () => void loadMessagesData(uid)
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [isLocalPreview, loadMessagesData, profile]);

  const profilesById = useMemo(() => {
    const map: Record<string, PublicProfile> = {};
    for (const p of publicProfiles) map[p.id] = p;
    if (profile) map[profile.id] = profile;
    return map;
  }, [profile, publicProfiles]);

  const currentCallPeer = useMemo(
    () =>
      profile
        ? {
            id: profile.id,
            username: profile.username,
            avatarUrl: profile.avatar_url ?? null,
            avatarIcon: profile.avatar_icon ?? null,
          }
        : null,
    [profile]
  );

  return (
    <ChatCallsProvider
      currentUser={currentCallPeer}
      isLocalPreview={isLocalPreview}
      onNotify={notify}
    >
    <div
      data-live-theme-active={liveThemeActive ? 'true' : undefined}
      className={`relative isolate min-h-screen text-[var(--text)] flex flex-col ${
        liveThemeActive ? 'bg-transparent' : 'bg-[var(--bg)]'
      }`}
    >
      <LiveThemeCanvas colorScheme={liveThemeColorScheme} />
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-xs safe-pt safe-px">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href={isLocalPreview ? '/?preview_shell=1' : '/'}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Feed</span>
            </Link>
            <Link href={isLocalPreview ? '/?preview_shell=1' : '/'}>
              <BrandMark size="sm" />
            </Link>
          </div>

          <ThemeToggle showPalettes />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-3 sm:px-4 py-6">
        {loading || !profile ? (
          <MessagesSkeleton />
        ) : (
          <MessagesView
            currentUserId={profile.id}
            currentUsername={profile.username}
            profilesById={profilesById}
            messages={messages}
            follows={follows}
            blockedIds={blockedIds}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onFindFriends={() =>
              router.push(
                isLocalPreview ? '/?preview_shell=1&tab=people' : '/?tab=people'
              )
            }
            onMessageSent={(msg) =>
              setMessages((prev) => upsertMessage(prev, msg))
            }
            onMessagesUpdated={(updatedList) =>
              setMessages((prev) => mergeMessages(prev, updatedList))
            }
            onMessagesRemovedForPartner={(partnerId) =>
              setMessages((prev) =>
                prev.filter(
                  (m) =>
                    m.sender_id !== partnerId && m.recipient_id !== partnerId
                )
              )
            }
            onUserBlocked={(blockedUserId, blockedUsername) => {
              setBlockedIds((prev) => [...prev, blockedUserId]);
              setFollows((prev) =>
                prev.filter(
                  (f) =>
                    f.follower_id !== blockedUserId &&
                    f.following_id !== blockedUserId
                )
              );
              notify(`Blocked @${blockedUsername}.`, 'info');
            }}
            onNotify={notify}
          />
        )}
      </main>

      {toasts.length > 0 && (
        <div className="pointer-events-none fixed bottom-5 right-4 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-bold text-[var(--text)] shadow-lg"
            >
              <span>{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <IncomingCallBanner />
      <CallOverlay />
    </div>
    </ChatCallsProvider>
  );
}
