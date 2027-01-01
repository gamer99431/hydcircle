'use client';

import { MotionStage } from '@/components/Motion';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Flag,
  Hash,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  ScrollText,
  Shield,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import ThemeToggle from '@/components/ThemeToggle';
import {
  LiveThemeCanvas,
  LiveThemeProvider,
  useLiveTheme,
  useLiveThemeColorScheme,
} from '@/features/live-themes';
import AdminModerationTab from '@/components/admin/AdminModerationTab';
import AdminUsersTab from '@/components/admin/AdminUsersTab';
import CityServersCard from '@/components/admin/CityServersCard';
import AdminChannelsTab from '@/components/admin/AdminChannelsTab';
import AdminTeamTab from '@/components/admin/AdminTeamTab';
import AdminAuditTab, {
  getAuditActionBadgeClass,
} from '@/components/admin/AdminAuditTab';
import { DEFAULT_CHANNELS } from '@/lib/constants';
import { formatRelativeTime, mergePosts } from '@/lib/feed-utils';
import { isEffectivelyOnline } from '@/lib/presence';
import {
  isPreviewShellAllowed,
  LOCAL_PREVIEW_PEERS,
  LOCAL_PREVIEW_POSTS,
  LOCAL_PREVIEW_PROFILE,
  LOCAL_PREVIEW_STORIES,
} from '@/lib/preview-fixtures';
import { isStaffRole, normalizeRole } from '@/lib/rbac';
import { getPlatformRoleBadge, RoleBadge } from '@/features/admin-roles';
import { supabase } from '@/lib/supabase';
import type {
  AdminAuditLog,
  Channel,
  Comment,
  Post,
  Profile,
  Report,
  Story,
  UserRole,
} from '@/lib/types';

type AdminTabId =
  | 'overview'
  | 'moderation'
  | 'users'
  | 'channels'
  | 'team'
  | 'audit';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const ADMIN_TABS: readonly {
  id: AdminTabId;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'moderation', label: 'Moderation', icon: Flag },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'channels', label: 'Channels', icon: Hash },
  { id: 'team', label: 'Admin Team', icon: Shield },
  { id: 'audit', label: 'Audit Log', icon: ScrollText },
] as const;

function buildLocalPreviewAdminUsers(actorRole: UserRole): Profile[] {
  const actor: Profile = {
    ...LOCAL_PREVIEW_PROFILE,
    role: actorRole,
  };
  const peerProfiles: Profile[] = [
    {
      ...LOCAL_PREVIEW_PEERS[0],
      full_name: 'Ananya',
      email: 'ananya@example.com',
      dob: '1999-05-12',
      gender: 'Female',
      phone: null,
      instagram_id: null,
      auth_provider: 'email',
      suspended_reason: '',
      suspended_at: null,
      updated_at: '2026-12-26T12:00:00.000Z',
    },
    {
      ...LOCAL_PREVIEW_PEERS[1],
      full_name: 'Karthik',
      email: 'karthik@example.com',
      dob: '2001-08-19',
      gender: 'Male',
      phone: null,
      instagram_id: null,
      auth_provider: 'email',
      suspended_reason: '',
      suspended_at: null,
      updated_at: '2026-12-26T12:00:00.000Z',
    },
    {
      id: '00000000-0000-0000-0000-000000000004',
      username: 'meera_cofounder',
      full_name: 'Meera',
      email: 'meera@example.com',
      dob: '1998-03-04',
      gender: 'Female',
      phone: null,
      instagram_id: null,
      auth_provider: 'email',
      avatar_url: '/avatars/anime/female-creator.jpg',
      avatar_icon: '🦉',
      bio: 'Co-organizing Hyderabad startup & AI demo nights',
      interests: ['startups', 'ai', 'meetups'],
      socials: {},
      is_private: false,
      dm_policy: 'request',
      presence: 'online',
      status_text: 'Reviewing community launches',
      role: 'co_founder',
      is_suspended: false,
      suspended_reason: '',
      suspended_at: null,
      profile_completed: true,
      last_seen_at: '2026-12-26T12:00:00.000Z',
      created_at: '2026-12-26T08:00:00.000Z',
      updated_at: '2026-12-26T12:00:00.000Z',
    },
  ];
  return [actor, ...peerProfiles];
}

const LOCAL_PREVIEW_REPORTS: Report[] = [
  {
    id: 'local-report-1',
    reporter_id: '00000000-0000-0000-0000-000000000003',
    target_type: 'post',
    target_id: 'local-seed-post-1',
    reason: 'Spam, scam, or fake referral — Check referral link legitimacy',
    status: 'open',
    reviewed_by: null,
    reviewed_at: null,
    resolution_note: '',
    created_at: '2026-12-26T11:58:00.000Z',
  },
];

const LOCAL_PREVIEW_AUDIT_LOGS: AdminAuditLog[] = [
  {
    id: 'local-audit-seed-1',
    actor_id: '00000000-0000-0000-0000-000000000001',
    action: 'role_changed',
    target_type: 'user',
    target_id: '00000000-0000-0000-0000-000000000002',
    details: {
      actor_role: 'founder',
      target_username: 'ananya_ai',
      previous_role: 'member',
      new_role: 'admin',
      note: 'Tech channels moderator',
    },
    created_at: '2026-12-26T10:15:00.000Z',
  },
];

export default function AdminPortalPage() {
  return (
    <LiveThemeProvider>
      <AdminPortalPageShell />
    </LiveThemeProvider>
  );
}

function AdminPortalPageShell() {
  const router = useRouter();
  const liveTheme = useLiveTheme();
  const liveThemeColorScheme = useLiveThemeColorScheme();
  const liveThemeActive = liveTheme.isActive;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLocalPreview, setIsLocalPreview] = useState(false);
  const [fromSettings, setFromSettings] = useState(false);

  const [actorProfile, setActorProfile] = useState<Profile | null>(null);
  const [accessRestricted, setAccessRestricted] = useState(false);
  const [adminTablesQueried, setAdminTablesQueried] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [users, setUsers] = useState<Profile[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [nowMs, setNowMs] = useState(() => 1798300000000);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const timer = window.setTimeout(() => {
      setFromSettings(params.get('from') === 'settings');
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const fetchAdminTables = useCallback(async () => {
    setRefreshing(true);
    const nowIso = new Date().toISOString();
    const [
      usersRes,
      channelsRes,
      postsRes,
      storiesRes,
      commentsRes,
      reportsRes,
      auditRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('channels').select('*').order('slug', { ascending: true }),
      supabase.from('posts').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }),
      supabase
        .from('stories')
        .select('*')
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: false }),
      supabase
        .from('comments')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
      supabase
        .from('admin_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);

    setAdminTablesQueried(true);
    if (usersRes.data) setUsers(usersRes.data as Profile[]);
    if (channelsRes.data) setChannels(channelsRes.data as Channel[]);
    if (postsRes.data) setPosts(postsRes.data as Post[]);
    if (storiesRes.data) setStories(storiesRes.data as Story[]);
    if (commentsRes.data) setComments(commentsRes.data as Comment[]);
    if (reportsRes.data) setReports(reportsRes.data as Report[]);
    if (auditRes.data) setAuditLogs(auditRes.data as AdminAuditLog[]);
    setRefreshing(false);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    const params = new URLSearchParams(window.location.search);
    const wantsPreview = isPreviewShellAllowed(
      window.location.hostname,
      window.location.search
    );

    if (wantsPreview) {
      const requestedRole = normalizeRole(
        params.get('preview_role') || 'founder'
      );
      const requestedSuspended = params.get('preview_suspended') === '1';

      const timer = window.setTimeout(() => {
        if (!active) return;
        setIsLocalPreview(true);
        const actor: Profile = {
          ...LOCAL_PREVIEW_PROFILE,
          role: requestedRole,
          is_suspended: requestedSuspended,
        };
        setActorProfile(actor);

        // Strict RBAC gate: do NOT populate or query admin tables for non-staff or suspended users!
        if (!isStaffRole(actor.role) || actor.is_suspended) {
          setAccessRestricted(true);
          setAdminTablesQueried(false);
          setLoading(false);
          return;
        }

        setAccessRestricted(false);
        setAdminTablesQueried(true);
        setUsers(buildLocalPreviewAdminUsers(requestedRole));
        setChannels(
          DEFAULT_CHANNELS.map((c, idx) => ({
            id: `seed-${idx}`,
            slug: c.slug,
            name: c.name,
            topic: c.topic,
            description: c.description,
            created_by: null,
            created_at: '2026-01-01T00:00:00.000Z',
          }))
        );
        setPosts(mergePosts(LOCAL_PREVIEW_POSTS));
        setStories(LOCAL_PREVIEW_STORIES);
        setReports(LOCAL_PREVIEW_REPORTS);
        setAuditLogs(LOCAL_PREVIEW_AUDIT_LOGS);
        setLoading(false);
      }, 0);

      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    async function verifyAndLoad() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!active) return;
      if (!session?.user) {
        router.replace('/signup?mode=login&next=%2Fadmin');
        return;
      }

      const { data: meRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!active) return;

      const me = (meRow as Profile | null) ?? null;
      if (!me || !isStaffRole(me.role) || me.is_suspended) {
        setActorProfile(me);
        setAccessRestricted(true);
        setAdminTablesQueried(false);
        setLoading(false);
        return;
      }

      setActorProfile(me);
      setAccessRestricted(false);
      await fetchAdminTables();
    }

    void verifyAndLoad();

    return () => {
      active = false;
    };
  }, [fetchAdminTables, router]);

  useEffect(() => {
    if (isLocalPreview || accessRestricted || !actorProfile) return;

    const ch = supabase
      .channel('hydcircle-v2-admin')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reports' },
        () => void fetchAdminTables()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_audit_logs' },
        () => void fetchAdminTables()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => void fetchAdminTables()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [accessRestricted, actorProfile, fetchAdminTables, isLocalPreview]);

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const u of users) map[u.id] = u;
    if (actorProfile) map[actorProfile.id] = actorProfile;
    return map;
  }, [actorProfile, users]);

  const kpis = useMemo(() => {
    const totalUsers = users.length;
    const onlineNow = users.filter((u) => isEffectivelyOnline(u, nowMs)).length;
    const suspendedUsers = users.filter((u) => u.is_suspended).length;
    const openReports = reports.filter((r) => r.status === 'open').length;
    const publicPosts = posts.filter((p) => p.visibility === 'public').length;
    const friendsPosts = posts.filter((p) => p.visibility === 'private').length;
    return {
      totalUsers,
      onlineNow,
      suspendedUsers,
      openReports,
      totalPosts: posts.length,
      publicPosts,
      friendsPosts,
      activeStories: stories.length,
      activeChannels: channels.length,
      auditEvents: auditLogs.length,
    };
  }, [
    auditLogs.length,
    channels.length,
    nowMs,
    posts,
    reports,
    stories.length,
    users,
  ]);

  const backHref = fromSettings
    ? isLocalPreview
      ? '/?preview_shell=1&tab=profile&settings=1'
      : '/?tab=profile&settings=1'
    : isLocalPreview
      ? '/?preview_shell=1'
      : '/';

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent-text)]" />
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          Verifying staff permissions…
        </p>
      </div>
    );
  }

  // Strict RBAC Gate: AdminAccessRestricted screen (zero admin data queried!)
  if (accessRestricted || !actorProfile) {
    return (
      <div
        data-testid="admin-access-restricted"
        data-admin-queried={String(adminTablesQueried)}
        className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col"
      >
        <header className="border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md safe-pt safe-px">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
            <Link href={isLocalPreview ? '/?preview_shell=1' : '/'}>
              <BrandMark size="sm" />
            </Link>
            <ThemeToggle showPalettes />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm space-y-4">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/14 text-[var(--warning)]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-extrabold">Admin Access Restricted</h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
              The CityCircle Admin Portal is restricted to active Founders,
              Co-Founders, and Admins.
            </p>
            <Link
              href={backHref}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-contrast)] hover:opacity-95"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to App</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      data-live-theme-active={liveThemeActive ? 'true' : undefined}
      className={`relative isolate min-h-screen text-[var(--text)] flex flex-col ${
        liveThemeActive ? 'bg-transparent' : 'bg-[var(--bg)]'
      }`}
    >
      <LiveThemeCanvas colorScheme={liveThemeColorScheme} />
      {/* Admin Portal Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 sm:px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark size="sm" showWordmark={false} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm sm:text-base font-extrabold">
                  CityCircle Admin
                </h1>
                <RoleBadge
                  role={getPlatformRoleBadge(
                    actorProfile.role,
                    actorProfile.username
                  )}
                />
              </div>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                Signed in as @{actorProfile.username}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                if (isLocalPreview) {
                  notify('Admin metrics refreshed!', 'success');
                } else {
                  void fetchAdminTables().then(() =>
                    notify('Admin metrics refreshed!', 'success')
                  );
                }
              }}
              aria-label="Refresh admin data"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <ThemeToggle showPalettes denseHeader />

            <Link
              href={backHref}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-95"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to App</span>
            </Link>
          </div>
        </div>

        {/* 6 Responsive Horizontal-Scroll Tabs (Zero overflow at 375px) */}
        <div className="mx-auto max-w-6xl px-3 sm:px-4 pb-2.5">
          <nav
            aria-label="Admin sections"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {ADMIN_TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                  {t.id === 'moderation' && kpis.openReports > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                        active
                          ? 'bg-white text-[var(--accent)]'
                          : 'bg-amber-500/20 text-[var(--warning)]'
                      }`}
                    >
                      {kpis.openReports}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Tab Body */}
      <MotionStage scene={activeTab} className="relative z-10 flex-1">
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 sm:px-4 py-5 space-y-5">
        {activeTab === 'overview' && (
          <>
            {(actorProfile.role === 'founder' || actorProfile.role === 'admin') && (
              <CityServersCard preview={isLocalPreview} onNotify={notify} />
            )}
            {/* 8 KPI Cards */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Total Users
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--text)]">
                  {kpis.totalUsers}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Online Now
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--success)]">
                  {kpis.onlineNow}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Suspended Users
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--danger)]">
                  {kpis.suspendedUsers}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('moderation')}
                className={`rounded-2xl border p-4 text-left shadow-xs transition cursor-pointer ${
                  kpis.openReports > 0
                    ? 'border-amber-500/45 bg-amber-500/12'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Open Reports
                </p>
                <p
                  className={`mt-1 text-2xl font-extrabold ${
                    kpis.openReports > 0
                      ? 'text-[var(--warning)]'
                      : 'text-[var(--text)]'
                  }`}
                >
                  {kpis.openReports}
                </p>
              </button>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Total Posts
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--text)]">
                  {kpis.totalPosts}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {kpis.publicPosts} Public &middot; {kpis.friendsPosts} Friends
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Public Stories
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--text)]">
                  {kpis.activeStories}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Active Channels
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--text)]">
                  {kpis.activeChannels}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  Audit Events
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--accent-text)]">
                  {kpis.auditEvents}
                </p>
              </div>
            </section>

            {/* Recent Audit Activity Preview */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 text-base font-extrabold">
                  <Activity className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>Recent Audit Activity</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className="text-xs font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  View all &rarr;
                </button>
              </div>

              {auditLogs.length === 0 ? (
                <p className="py-4 text-xs text-[var(--text-muted)]">
                  No staff actions logged yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {auditLogs.slice(0, 5).map((entry) => {
                    const actorHandle =
                      profilesById[entry.actor_id]?.username || 'staff';
                    return (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${getAuditActionBadgeClass(
                              entry.action
                            )}`}
                          >
                            {entry.action}
                          </span>
                          <span className="font-bold text-[var(--text)]">
                            @{actorHandle}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            &rarr; {entry.target_type}:
                            {entry.target_id.slice(0, 20)}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {formatRelativeTime(entry.created_at, nowMs)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'moderation' && (
          <AdminModerationTab
            actorId={actorProfile.id}
            reports={reports}
            posts={posts}
            stories={stories}
            comments={comments}
            profilesById={profilesById}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onReportUpdated={(updated) =>
              setReports((prev) =>
                prev.map((r) => (r.id === updated.id ? updated : r))
              )
            }
            onPostRemoved={(id) =>
              setPosts((prev) => prev.filter((p) => p.id !== id))
            }
            onStoryRemoved={(id) =>
              setStories((prev) => prev.filter((s) => s.id !== id))
            }
            onCommentRemoved={(id) =>
              setComments((prev) => prev.filter((c) => c.id !== id))
            }
            onAuditLogged={(entry) =>
              setAuditLogs((prev) => [entry, ...prev])
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'users' && (
          <AdminUsersTab
            actorId={actorProfile.id}
            actorRole={actorProfile.role}
            users={users}
            isLocalPreview={isLocalPreview}
            onUserUpdated={(updated) =>
              setUsers((prev) =>
                prev.map((u) => (u.id === updated.id ? updated : u))
              )
            }
            onAuditLogged={(entry) =>
              setAuditLogs((prev) => [entry, ...prev])
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'channels' && (
          <AdminChannelsTab
            activeCity={actorProfile.active_city}
            actorId={actorProfile.id}
            channels={channels}
            posts={posts}
            isLocalPreview={isLocalPreview}
            onChannelCreated={(created) =>
              setChannels((prev) => [...prev, created])
            }
            onChannelUpdated={(updated) =>
              setChannels((prev) =>
                prev.map((c) => (c.id === updated.id ? updated : c))
              )
            }
            onChannelDeleted={(id) =>
              setChannels((prev) => prev.filter((c) => c.id !== id))
            }
            onAuditLogged={(entry) =>
              setAuditLogs((prev) => [entry, ...prev])
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'team' && (
          <AdminTeamTab
            actorId={actorProfile.id}
            actorRole={actorProfile.role}
            users={users}
            isLocalPreview={isLocalPreview}
            onUserUpdated={(updated) =>
              setUsers((prev) =>
                prev.map((u) => (u.id === updated.id ? updated : u))
              )
            }
            onAuditLogged={(entry) =>
              setAuditLogs((prev) => [entry, ...prev])
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'audit' && (
          <AdminAuditTab
            logs={auditLogs}
            profilesById={profilesById}
            nowMs={nowMs}
          />
        )}
      </main>
      </MotionStage>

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
    </div>
  );
}
