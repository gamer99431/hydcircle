'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Shield,
  ShieldAlert,
  LayoutDashboard,
  Flag,
  Users,
  Hash,
  Crown,
  ScrollText,
  RefreshCw,
  ArrowLeft,
  Sun,
  Moon,
  Trash2,
  CheckCircle2,
  XCircle,
  MessageSquare,
  FileText,
  Sparkles,
  UserX,
  Activity,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/constants';
import {
  getRoleMeta,
  isStaffRole,
  normalizeRole,
} from '@/lib/rbac';
import type {
  AdminAuditLog,
  Channel,
  ColorMode,
  Comment,
  Moment,
  Post,
  Profile,
  Report,
  ReportStatus,
  UserRole,
} from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminChannelsTab } from './AdminChannelsTab';
import { AdminTeamTab } from './AdminTeamTab';

export type AdminTab =
  | 'overview'
  | 'moderation'
  | 'users'
  | 'channels'
  | 'team'
  | 'audit';

type ContentSubTab = 'posts' | 'moments' | 'comments';

export function AdminAccessRestricted({
  username,
  role,
  isSuspended,
}: {
  username?: string;
  role?: string | null;
  isSuspended?: boolean;
}) {
  const roleMeta = getRoleMeta(role);
  return (
    <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-3xl p-7 text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/12 border border-rose-500/30 text-rose-500 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-extrabold tracking-tight">
            Access Restricted
          </h1>
          <p className="text-sm text-[var(--hc-muted)] leading-relaxed">
            {isSuspended
              ? 'Your staff access is currently suspended. Contact a HydCircle Founder for assistance.'
              : 'The HydCircle Admin Portal is strictly restricted to authorized Founders, Co-Founders, and Admins.'}
          </p>
        </div>

        {username && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs">
            <span className="font-semibold">@{username}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${roleMeta.badgeClass}`}
            >
              {roleMeta.emoji} {roleMeta.label}
            </span>
          </div>
        )}

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-[var(--hc-accent)] text-white text-sm font-semibold hover:opacity-90 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to HydCircle
          </Link>
        </div>
      </div>
    </main>
  );
}

const ACTION_BADGE_MAP: Record<string, { label: string; className: string }> = {
  role_changed: {
    label: 'Role Changed',
    className:
      'bg-violet-500/15 text-violet-700 border-violet-500/35 [html[data-mode=dark]_&]:text-violet-300',
  },
  user_suspended: {
    label: 'User Suspended',
    className:
      'bg-rose-500/15 text-rose-700 border-rose-500/35 [html[data-mode=dark]_&]:text-rose-300',
  },
  user_restored: {
    label: 'User Restored',
    className:
      'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 [html[data-mode=dark]_&]:text-emerald-300',
  },
  report_resolved: {
    label: 'Report Resolved',
    className:
      'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 [html[data-mode=dark]_&]:text-emerald-300',
  },
  report_dismissed: {
    label: 'Report Dismissed',
    className:
      'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] border-[var(--hc-border)]',
  },
  post_removed: {
    label: 'Post Removed',
    className:
      'bg-amber-500/15 text-amber-700 border-amber-500/35 [html[data-mode=dark]_&]:text-amber-300',
  },
  moment_removed: {
    label: 'Story Removed',
    className:
      'bg-amber-500/15 text-amber-700 border-amber-500/35 [html[data-mode=dark]_&]:text-amber-300',
  },
  comment_removed: {
    label: 'Comment Removed',
    className:
      'bg-amber-500/15 text-amber-700 border-amber-500/35 [html[data-mode=dark]_&]:text-amber-300',
  },
  channel_deleted: {
    label: 'Channel Deleted',
    className:
      'bg-rose-500/15 text-rose-700 border-rose-500/35 [html[data-mode=dark]_&]:text-rose-300',
  },
  channel_created: {
    label: 'Channel Created',
    className:
      'bg-sky-500/15 text-sky-700 border-sky-500/35 [html[data-mode=dark]_&]:text-sky-300',
  },
  channel_updated: {
    label: 'Channel Updated',
    className:
      'bg-sky-500/15 text-sky-700 border-sky-500/35 [html[data-mode=dark]_&]:text-sky-300',
  },
};

function formatAuditAction(action: string) {
  return (
    ACTION_BADGE_MAP[action] ?? {
      label: action.replace(/_/g, ' '),
      className: 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] border-[var(--hc-border)]',
    }
  );
}

export function AdminPortal() {
  const router = useRouter();

  // Theme state synced with main HydCircle app
  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const savedMode = localStorage.getItem('hc_mode');
      return savedMode === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Gate & auth state
  const [checkingGate, setCheckingGate] = useState(true);
  const [currentStaff, setCurrentStaff] = useState<Profile | null>(null);
  const [deniedProfile, setDeniedProfile] = useState<Profile | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  // Admin portal state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live datasets
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // Moderation UI state
  const [reportFilter, setReportFilter] = useState<ReportStatus | 'all'>('open');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('posts');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Audit filter state
  const [auditActionFilter, setAuditActionFilter] = useState<string>('all');

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  }

  // Sync persisted theme palette & color mode onto documentElement
  useEffect(() => {
    try {
      const savedPalette = localStorage.getItem('hc_palette');
      if (savedPalette && ['violet', 'coral', 'gold', 'mint'].includes(savedPalette)) {
        document.documentElement.dataset.palette = savedPalette;
        document.documentElement.dataset.theme = savedPalette;
      }
    } catch {
      // ignore
    }
    document.documentElement.dataset.mode = colorMode;
    try {
      localStorage.setItem('hc_mode', colorMode);
    } catch {
      // ignore
    }
  }, [colorMode]);

  const loadAdminData = useCallback(async () => {
    setRefreshing(true);
    setSchemaNotice(null);

    const [
      profRes,
      postRes,
      commRes,
      momRes,
      chanRes,
      repRes,
      logRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('posts').select('*').order('created_at', { ascending: false }),
      supabase.from('comments').select('*').order('created_at', { ascending: false }),
      supabase.from('moments').select('*').order('created_at', { ascending: false }),
      supabase.from('channels').select('*').order('created_at', { ascending: true }),
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
      supabase
        .from('admin_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);

    if (profRes.data) setProfiles(profRes.data as Profile[]);
    if (postRes.data) setPosts(postRes.data as Post[]);
    if (commRes.data) setComments(commRes.data as Comment[]);
    if (momRes.data) setMoments(momRes.data as Moment[]);
    if (chanRes.data) setChannels(chanRes.data as Channel[]);
    if (repRes.data) {
      setReports(
        (repRes.data as Report[]).map((r) => ({
          ...r,
          status: (r.status || 'open') as ReportStatus,
        }))
      );
    }
    if (logRes.error) {
      setSchemaNotice(
        'Admin audit log or RBAC columns are not yet applied in Supabase. Run the updated supabase/schema.sql in your Supabase SQL Editor.'
      );
    } else if (logRes.data) {
      setAuditLogs(logRes.data as AdminAuditLog[]);
    }

    setRefreshing(false);
  }, []);

  // Strict RBAC gate: verify signed-in user's profile BEFORE fetching any admin tables
  useEffect(() => {
    let active = true;

    async function verifyStaffAccess() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        router.replace('/signup');
        return;
      }

      const { data: profileData, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      const profile = (profileData as Profile | null) ?? null;

      if (
        error ||
        !profile ||
        !isStaffRole(profile.role) ||
        Boolean(profile.is_suspended)
      ) {
        setDeniedProfile(profile);
        setAccessDenied(true);
        setCheckingGate(false);
        return;
      }

      setCurrentStaff(profile);
      setAccessDenied(false);
      setCheckingGate(false);
      await loadAdminData();
    }

    void verifyStaffAccess();

    return () => {
      active = false;
    };
  }, [router, loadAdminData]);

  // Realtime sync only after staff gate passes
  useEffect(() => {
    if (!currentStaff) return;

    const channel = supabase
      .channel('hydcircle-admin-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reports' },
        () => void loadAdminData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_audit_logs' },
        () => void loadAdminData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        () => void loadAdminData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'moments' },
        () => void loadAdminData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentStaff, loadAdminData]);

  // Derived lookups & KPIs
  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const postsById = useMemo(() => {
    const map: Record<string, Post> = {};
    for (const p of posts) map[p.id] = p;
    return map;
  }, [posts]);

  const kpis = useMemo(() => {
    const totalUsers = profiles.length;
    const onlineUsers = profiles.filter(
      (p) => p.presence === 'online' && !p.is_suspended
    ).length;
    const suspendedUsers = profiles.filter((p) => Boolean(p.is_suspended)).length;
    const publicPosts = posts.filter((p) => p.visibility === 'public').length;
    const privatePosts = posts.filter((p) => p.visibility === 'private').length;
    const openReports = reports.filter((r) => (r.status || 'open') === 'open').length;
    const staffCount = profiles.filter((p) => isStaffRole(p.role)).length;
    return {
      totalUsers,
      onlineUsers,
      suspendedUsers,
      totalPosts: posts.length,
      publicPosts,
      privatePosts,
      totalMoments: moments.length,
      totalChannels: channels.length,
      openReports,
      staffCount,
    };
  }, [profiles, posts, moments, channels, reports]);

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    return reports.filter((r) => (r.status || 'open') === reportFilter);
  }, [reports, reportFilter]);

  const auditActionOptions = useMemo(() => {
    const set = new Set<string>(Object.keys(ACTION_BADGE_MAP));
    for (const log of auditLogs) set.add(log.action);
    return Array.from(set);
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    if (auditActionFilter === 'all') return auditLogs;
    return auditLogs.filter((l) => l.action === auditActionFilter);
  }, [auditLogs, auditActionFilter]);

  async function writeAuditLog(params: {
    action: string;
    targetType: AdminAuditLog['target_type'];
    targetId: string;
    details?: Record<string, unknown>;
  }) {
    if (!currentStaff) return;
    const actorRole: UserRole = normalizeRole(currentStaff.role);
    const { data } = await supabase
      .from('admin_audit_logs')
      .insert({
        actor_id: currentStaff.id,
        actor_role: actorRole,
        action: params.action,
        target_type: params.targetType,
        target_id: params.targetId,
        details: params.details ?? {},
      })
      .select('*')
      .single();

    if (data) {
      setAuditLogs((prev) => [data as AdminAuditLog, ...prev]);
    }
  }

  async function handleDismissReport(report: Report) {
    if (!currentStaff) return;
    setBusyId(report.id);
    const note = (resolutionNotes[report.id] ?? '').trim();
    const nowIso = new Date().toISOString();

    const { error } = await supabase
      .from('reports')
      .update({
        status: 'dismissed',
        reviewed_by: currentStaff.id,
        reviewed_at: nowIso,
        resolution_note: note,
      })
      .eq('id', report.id);

    if (error) {
      setBusyId(null);
      showToast(`Failed to dismiss report: ${error.message}`);
      return;
    }

    setReports((prev) =>
      prev.map((r) =>
        r.id === report.id
          ? {
              ...r,
              status: 'dismissed',
              reviewed_by: currentStaff.id,
              reviewed_at: nowIso,
              resolution_note: note,
            }
          : r
      )
    );

    await writeAuditLog({
      action: 'report_dismissed',
      targetType: 'report',
      targetId: report.id,
      details: {
        post_id: report.post_id,
        reason: report.reason,
        resolution_note: note,
      },
    });

    setBusyId(null);
    showToast('Report dismissed and logged.');
  }

  async function handleRemovePostAndResolve(report: Report) {
    if (!currentStaff) return;
    setBusyId(report.id);
    const note = (resolutionNotes[report.id] ?? '').trim();
    const nowIso = new Date().toISOString();
    const offendingPost = postsById[report.post_id];
    const offendingAuthor = offendingPost
      ? profilesById[offendingPost.author_id]?.username
      : undefined;

    // 1. Mark report resolved before deleting the post (reports.post_id cascades on delete)
    const { error: repError } = await supabase
      .from('reports')
      .update({
        status: 'resolved',
        reviewed_by: currentStaff.id,
        reviewed_at: nowIso,
        resolution_note: note || 'Offending post removed by staff',
      })
      .eq('id', report.id);

    if (repError) {
      setBusyId(null);
      showToast(`Failed to update report: ${repError.message}`);
      return;
    }

    // 2. Delete offending post if it still exists
    if (offendingPost) {
      const { error: delError } = await supabase
        .from('posts')
        .delete()
        .eq('id', report.post_id);

      if (delError) {
        setBusyId(null);
        showToast(`Failed to remove post: ${delError.message}`);
        return;
      }

      setPosts((prev) => prev.filter((p) => p.id !== report.post_id));

      await writeAuditLog({
        action: 'post_removed',
        targetType: 'post',
        targetId: report.post_id,
        details: {
          via_report_id: report.id,
          author_username: offendingAuthor ?? 'unknown',
          snippet: offendingPost.content.slice(0, 120),
        },
      });
    }

    await writeAuditLog({
      action: 'report_resolved',
      targetType: 'report',
      targetId: report.id,
      details: {
        post_id: report.post_id,
        reason: report.reason,
        resolution_note: note || 'Offending post removed by staff',
      },
    });

    // Reflect resolved status in UI (or remove cascaded reports cleanly on refresh)
    setReports((prev) =>
      prev.map((r) =>
        r.id === report.id
          ? {
              ...r,
              status: 'resolved',
              reviewed_by: currentStaff.id,
              reviewed_at: nowIso,
              resolution_note: note || 'Offending post removed by staff',
            }
          : r
      )
    );

    setBusyId(null);
    showToast('Post removed, report resolved, and audit logged.');
  }

  async function handleProactiveRemove(
    kind: 'post' | 'moment' | 'comment',
    id: string,
    snippet: string,
    authorUsername?: string
  ) {
    if (!currentStaff) return;
    setBusyId(id);

    const table =
      kind === 'post' ? 'posts' : kind === 'moment' ? 'moments' : 'comments';
    const action =
      kind === 'post'
        ? 'post_removed'
        : kind === 'moment'
          ? 'moment_removed'
          : 'comment_removed';

    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      setBusyId(null);
      showToast(`Could not remove ${kind}: ${error.message}`);
      return;
    }

    if (kind === 'post') setPosts((prev) => prev.filter((p) => p.id !== id));
    if (kind === 'moment') setMoments((prev) => prev.filter((m) => m.id !== id));
    if (kind === 'comment') setComments((prev) => prev.filter((c) => c.id !== id));

    await writeAuditLog({
      action,
      targetType: kind,
      targetId: id,
      details: {
        author_username: authorUsername ?? 'unknown',
        snippet: snippet.slice(0, 120),
      },
    });

    setBusyId(null);
    showToast(`${kind === 'moment' ? 'Public Story' : kind[0].toUpperCase() + kind.slice(1)} removed and logged.`);
  }

  async function handleSetSuspension(
    target: Profile,
    suspend: boolean,
    reason: string
  ) {
    if (!currentStaff) return;
    setBusyId(target.id);
    const { error } = await supabase.rpc('admin_set_suspension', {
      target_user_id: target.id,
      suspend,
      reason,
    });
    if (error) {
      setBusyId(null);
      showToast(`Suspension update failed: ${error.message}`);
      return;
    }
    await loadAdminData();
    setBusyId(null);
    showToast(
      suspend
        ? `@${target.username} suspended and logged.`
        : `@${target.username} restored and logged.`
    );
  }

  async function handleSetUserRole(target: Profile, newRole: UserRole) {
    if (!currentStaff) return;
    setBusyId(target.id);
    const { error } = await supabase.rpc('admin_set_user_role', {
      target_user_id: target.id,
      new_role: newRole,
    });
    if (error) {
      setBusyId(null);
      showToast(`Role update failed: ${error.message}`);
      return;
    }
    await loadAdminData();
    setBusyId(null);
    showToast(
      `@${target.username} is now ${getRoleMeta(newRole).label} (logged).`
    );
  }

  async function handleCreateChannel(payload: {
    slug: string;
    interest: string;
    description: string;
  }): Promise<boolean> {
    if (!currentStaff) return false;
    const { data, error } = await supabase
      .from('channels')
      .insert({
        slug: payload.slug,
        interest: payload.interest,
        description: payload.description,
        created_by: currentStaff.id,
      })
      .select('*')
      .single();

    if (error || !data) {
      showToast(`Could not create channel: ${error?.message ?? 'Unknown error'}`);
      return false;
    }

    const created = data as Channel;
    setChannels((prev) => [...prev, created]);
    await writeAuditLog({
      action: 'channel_created',
      targetType: 'channel',
      targetId: created.id,
      details: { slug: created.slug, interest: created.interest },
    });
    showToast(`Created #${created.slug} and logged.`);
    return true;
  }

  async function handleUpdateChannel(
    channel: Channel,
    updates: { interest: string; description: string }
  ): Promise<boolean> {
    if (!currentStaff) return false;
    setBusyId(channel.id);
    const { error } = await supabase
      .from('channels')
      .update(updates)
      .eq('id', channel.id);

    if (error) {
      setBusyId(null);
      showToast(`Could not update channel: ${error.message}`);
      return false;
    }

    setChannels((prev) =>
      prev.map((c) => (c.id === channel.id ? { ...c, ...updates } : c))
    );
    await writeAuditLog({
      action: 'channel_updated',
      targetType: 'channel',
      targetId: channel.id,
      details: {
        slug: channel.slug,
        interest: updates.interest,
        description: updates.description,
      },
    });
    setBusyId(null);
    showToast(`Updated #${channel.slug} and logged.`);
    return true;
  }

  async function handleDeleteChannel(channel: Channel) {
    if (!currentStaff) return;
    setBusyId(channel.id);
    const { error } = await supabase
      .from('channels')
      .delete()
      .eq('id', channel.id);

    if (error) {
      setBusyId(null);
      showToast(`Could not delete channel: ${error.message}`);
      return;
    }

    setChannels((prev) => prev.filter((c) => c.id !== channel.id));
    await writeAuditLog({
      action: 'channel_deleted',
      targetType: 'channel',
      targetId: channel.id,
      details: { slug: channel.slug, interest: channel.interest },
    });
    setBusyId(null);
    showToast(`Deleted #${channel.slug} and logged.`);
  }

  // Loading gate state
  if (checkingGate) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--hc-bg)] text-[var(--hc-muted)] text-sm">
        Verifying HydCircle Admin access...
      </div>
    );
  }

  // Non-staff / suspended access denied screen (zero admin data fetched)
  if (accessDenied || !currentStaff) {
    return (
      <AdminAccessRestricted
        username={deniedProfile?.username}
        role={deniedProfile?.role}
        isSuspended={deniedProfile?.is_suspended}
      />
    );
  }

  const staffRoleMeta = getRoleMeta(currentStaff.role);
  const tabItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'moderation',
      label: 'Moderation',
      icon: <Flag className="w-4 h-4" />,
      badge: kpis.openReports > 0 ? kpis.openReports : undefined,
    },
    {
      id: 'users',
      label: 'Users',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'channels',
      label: 'Channels',
      icon: <Hash className="w-4 h-4" />,
    },
    {
      id: 'team',
      label: 'Admin Team',
      icon: <Crown className="w-4 h-4" />,
    },
    {
      id: 'audit',
      label: 'Audit Log',
      icon: <ScrollText className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] pb-[calc(3rem+env(safe-area-inset-bottom))] overflow-x-clip">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 bg-[var(--hc-surface)]/95 backdrop-blur-md border-b border-[var(--hc-border)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 min-h-15 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--hc-accent)] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight leading-none">
                  HydCircle Admin
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${staffRoleMeta.badgeClass}`}
                >
                  {staffRoleMeta.emoji} {staffRoleMeta.label}
                </span>
              </div>
              <p className="text-[11px] text-[var(--hc-muted)] truncate mt-0.5">
                Signed in as @{currentStaff.username}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              title="Refresh admin data"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold hover:border-[var(--hc-accent)] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))
              }
              title="Toggle color mode"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] cursor-pointer"
            >
              {colorMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <Link
              href="/"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to App</span>
            </Link>
          </div>
        </div>

        {/* Horizontal Tab Bar */}
        <div className="max-w-6xl mx-auto px-3 sm:px-4 border-t border-[var(--hc-border)]">
          <nav
            aria-label="Admin Portal sections"
            className="flex items-center gap-1 overflow-x-auto py-2"
          >
            {tabItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-[var(--hc-accent)] text-white shadow-xs'
                      : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge != null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
        {schemaNotice && (
          <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-600 [html[data-mode=dark]_&]:text-amber-300">
            {schemaNotice}
          </div>
        )}

        {/* ==================== OVERVIEW TAB ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              <KpiCard
                label="Total Users"
                value={kpis.totalUsers}
                sub={`${kpis.staffCount} staff members`}
                icon={<Users className="w-4 h-4 text-[var(--hc-accent)]" />}
              />
              <KpiCard
                label="Online Now"
                value={kpis.onlineUsers}
                sub="Active presence"
                icon={<Activity className="w-4 h-4 text-emerald-500" />}
              />
              <KpiCard
                label="Suspended Users"
                value={kpis.suspendedUsers}
                sub="Restricted access"
                icon={<UserX className="w-4 h-4 text-rose-500" />}
              />
              <KpiCard
                label="Open Reports"
                value={kpis.openReports}
                sub={kpis.openReports > 0 ? 'Needs review' : 'All caught up'}
                highlight={kpis.openReports > 0}
                icon={
                  <Flag
                    className={`w-4 h-4 ${
                      kpis.openReports > 0 ? 'text-rose-500' : 'text-[var(--hc-muted)]'
                    }`}
                  />
                }
                onClick={() => setActiveTab('moderation')}
              />
              <KpiCard
                label="Total Posts"
                value={kpis.totalPosts}
                sub={`${kpis.publicPosts} public · ${kpis.privatePosts} private`}
                icon={<FileText className="w-4 h-4 text-sky-500" />}
              />
              <KpiCard
                label="Public Stories"
                value={kpis.totalMoments}
                sub="Photos & 30s videos"
                icon={<Sparkles className="w-4 h-4 text-fuchsia-500" />}
              />
              <KpiCard
                label="Active Channels"
                value={kpis.totalChannels}
                sub="Hyderabad communities"
                icon={<Hash className="w-4 h-4 text-amber-500" />}
              />
              <KpiCard
                label="Audit Events"
                value={auditLogs.length}
                sub="Recorded staff actions"
                icon={<ScrollText className="w-4 h-4 text-[var(--hc-accent)]" />}
                onClick={() => setActiveTab('audit')}
              />
            </section>

            {/* Recent Audit Activity Preview */}
            <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">Recent Audit Activity</h2>
                  <p className="text-xs text-[var(--hc-muted)]">
                    Latest moderation and role-management actions across HydCircle
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className="text-xs font-semibold text-[var(--hc-accent)] hover:underline cursor-pointer shrink-0"
                >
                  View all
                </button>
              </div>

              {auditLogs.length === 0 ? (
                <p className="text-xs text-[var(--hc-muted)] py-4 text-center">
                  No staff actions logged yet. Moderation and role changes appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-[var(--hc-border)]">
                  {auditLogs.slice(0, 6).map((log) => {
                    const actor = profilesById[log.actor_id];
                    const actorMeta = getRoleMeta(log.actor_role);
                    const badge = formatAuditAction(log.action);
                    return (
                      <div
                        key={log.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-semibold">
                            @{actor?.username || 'staff'}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${actorMeta.badgeClass}`}
                          >
                            {actorMeta.shortLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-[var(--hc-muted)] truncate">
                            {log.target_type} · {log.target_id.slice(0, 8)}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--hc-muted)] shrink-0">
                          {timeAgo(log.created_at)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== MODERATION TAB ==================== */}
        {activeTab === 'moderation' && (
          <div className="space-y-6">
            {/* Reports Queue */}
            <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Reports Queue</h2>
                  <p className="text-xs text-[var(--hc-muted)]">
                    Review member reports, dismiss false positives, or remove violating posts.
                  </p>
                </div>

                <div className="inline-flex flex-wrap rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-1 text-xs font-semibold gap-1">
                  {(['open', 'resolved', 'dismissed', 'all'] as const).map((status) => {
                    const count =
                      status === 'all'
                        ? reports.length
                        : reports.filter((r) => (r.status || 'open') === status).length;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setReportFilter(status)}
                        className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${
                          reportFilter === status
                            ? 'bg-[var(--hc-accent)] text-white'
                            : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                        }`}
                      >
                        {status} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredReports.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
                  No {reportFilter === 'all' ? '' : reportFilter} reports right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredReports.map((report) => {
                    const reporter = profilesById[report.reporter_id];
                    const post = postsById[report.post_id];
                    const postAuthor = post ? profilesById[post.author_id] : null;
                    const reviewer = report.reviewed_by
                      ? profilesById[report.reviewed_by]
                      : null;
                    const status = report.status || 'open';
                    const isBusy = busyId === report.id;

                    return (
                      <article
                        key={report.id}
                        className="rounded-2xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                status === 'open'
                                  ? 'bg-rose-500/15 text-rose-600 [html[data-mode=dark]_&]:text-rose-300 border border-rose-500/35'
                                  : status === 'resolved'
                                    ? 'bg-emerald-500/15 text-emerald-700 [html[data-mode=dark]_&]:text-emerald-300 border border-emerald-500/35'
                                    : 'bg-[var(--hc-surface)] text-[var(--hc-muted)] border border-[var(--hc-border)]'
                              }`}
                            >
                              {status}
                            </span>
                            <span className="font-semibold">
                              Reported by @{reporter?.username || 'member'}
                            </span>
                            <span className="text-[var(--hc-muted)]">
                              · {timeAgo(report.created_at)}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-[var(--hc-muted)]">
                            #{report.id.slice(0, 8)}
                          </span>
                        </div>

                        <div className="text-xs">
                          <span className="font-semibold text-rose-500">Reason: </span>
                          <span>{report.reason}</span>
                        </div>

                        <div className="rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-3 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[var(--hc-muted)]">
                            <span>
                              Offending post by{' '}
                              <strong className="text-[var(--hc-text)]">
                                @{postAuthor?.username || 'deleted-author'}
                              </strong>
                            </span>
                            {post && (
                              <span className="uppercase font-semibold">
                                {post.visibility}
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                            {post
                              ? post.content || '[Media / structured card post]'
                              : '[Post has already been removed]'}
                          </p>
                        </div>

                        {status === 'open' ? (
                          <div className="space-y-2.5 pt-1">
                            <input
                              value={resolutionNotes[report.id] ?? ''}
                              onChange={(e) =>
                                setResolutionNotes((prev) => ({
                                  ...prev,
                                  [report.id]: e.target.value,
                                }))
                              }
                              placeholder="Optional resolution note for audit log..."
                              className="w-full rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDismissReport(report)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface)] text-xs font-semibold hover:border-[var(--hc-accent)] disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Dismiss Report
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRemovePostAndResolve(report)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Remove Post &amp; Resolve
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--hc-muted)] flex flex-wrap items-center gap-2">
                            <span>
                              Reviewed by @{reviewer?.username || 'staff'}
                              {report.reviewed_at ? ` · ${timeAgo(report.reviewed_at)}` : ''}
                            </span>
                            {report.resolution_note && (
                              <span>· Note: &ldquo;{report.resolution_note}&rdquo;</span>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Proactive Recent Content Moderation */}
            <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Recent Content</h2>
                  <p className="text-xs text-[var(--hc-muted)]">
                    Proactively inspect and remove violating Posts, Public Stories, or Comments.
                  </p>
                </div>

                <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-1 text-xs font-semibold gap-1">
                  <button
                    type="button"
                    onClick={() => setContentSubTab('posts')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                      contentSubTab === 'posts'
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" /> Posts ({posts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentSubTab('moments')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                      contentSubTab === 'moments'
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Stories ({moments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentSubTab('comments')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                      contentSubTab === 'comments'
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Comments ({comments.length})
                  </button>
                </div>
              </div>

              {contentSubTab === 'posts' && (
                <div className="divide-y divide-[var(--hc-border)]">
                  {posts.slice(0, 20).map((post) => {
                    const author = profilesById[post.author_id];
                    return (
                      <div
                        key={post.id}
                        className="py-3 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Avatar profile={author} size="xs" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-semibold">
                                @{author?.username || 'member'}
                              </span>
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-muted)]">
                                {post.visibility}
                              </span>
                              <span className="text-[11px] text-[var(--hc-muted)]">
                                · {timeAgo(post.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--hc-text)] mt-1 line-clamp-2 break-words">
                              {post.content || '[Media / structured card post]'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === post.id}
                          onClick={() =>
                            void handleProactiveRemove(
                              'post',
                              post.id,
                              post.content || '[Media post]',
                              author?.username
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500 hover:text-white transition shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                    );
                  })}
                  {posts.length === 0 && (
                    <p className="text-xs text-[var(--hc-muted)] py-6 text-center">
                      No posts found.
                    </p>
                  )}
                </div>
              )}

              {contentSubTab === 'moments' && (
                <div className="divide-y divide-[var(--hc-border)]">
                  {moments.slice(0, 20).map((m) => {
                    const author = profilesById[m.author_id];
                    return (
                      <div
                        key={m.id}
                        className="py-3 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Avatar profile={author} size="xs" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-semibold">
                                @{author?.username || 'member'}
                              </span>
                              {m.media_type && (
                                <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-muted)]">
                                  {m.media_type}
                                </span>
                              )}
                              <span className="text-[11px] text-[var(--hc-muted)]">
                                · {timeAgo(m.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--hc-text)] mt-1 break-words">
                              {m.emoji} {m.caption || '[Visual Public Story]'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() =>
                            void handleProactiveRemove(
                              'moment',
                              m.id,
                              m.caption || m.emoji,
                              author?.username
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500 hover:text-white transition shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                    );
                  })}
                  {moments.length === 0 && (
                    <p className="text-xs text-[var(--hc-muted)] py-6 text-center">
                      No Public Stories found.
                    </p>
                  )}
                </div>
              )}

              {contentSubTab === 'comments' && (
                <div className="divide-y divide-[var(--hc-border)]">
                  {comments.slice(0, 25).map((c) => {
                    const author = profilesById[c.author_id];
                    return (
                      <div
                        key={c.id}
                        className="py-3 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Avatar profile={author} size="xs" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-semibold">
                                @{author?.username || 'member'}
                              </span>
                              <span className="text-[11px] text-[var(--hc-muted)]">
                                · {timeAgo(c.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--hc-text)] mt-1 break-words">
                              {c.content || (c.gif ? `[GIF: ${c.gif.title}]` : '[Comment]')}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() =>
                            void handleProactiveRemove(
                              'comment',
                              c.id,
                              c.content || '[GIF comment]',
                              author?.username
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500 hover:text-white transition shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                    );
                  })}
                  {comments.length === 0 && (
                    <p className="text-xs text-[var(--hc-muted)] py-6 text-center">
                      No comments found.
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== USERS TAB ==================== */}
        {activeTab === 'users' && (
          <AdminUsersTab
            currentStaff={currentStaff}
            profiles={profiles}
            busyId={busyId}
            onSetSuspension={handleSetSuspension}
          />
        )}

        {/* ==================== CHANNELS TAB ==================== */}
        {activeTab === 'channels' && (
          <AdminChannelsTab
            channels={channels}
            posts={posts}
            profilesById={profilesById}
            busyId={busyId}
            onCreateChannel={handleCreateChannel}
            onUpdateChannel={handleUpdateChannel}
            onDeleteChannel={handleDeleteChannel}
          />
        )}

        {/* ==================== ADMIN TEAM TAB ==================== */}
        {activeTab === 'team' && (
          <AdminTeamTab
            currentStaff={currentStaff}
            profiles={profiles}
            busyId={busyId}
            onSetUserRole={handleSetUserRole}
          />
        )}

        {/* ==================== AUDIT LOG TAB ==================== */}
        {activeTab === 'audit' && (
          <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Admin Audit Log</h2>
                <p className="text-xs text-[var(--hc-muted)]">
                  Append-only chronological history of every staff moderation &amp; role change.
                </p>
              </div>

              <select
                aria-label="Filter audit log by action"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-1.5 text-xs font-semibold outline-none focus:border-[var(--hc-accent)]"
              >
                <option value="all">All Actions ({auditLogs.length})</option>
                {auditActionOptions.map((action) => (
                  <option key={action} value={action}>
                    {formatAuditAction(action).label}
                  </option>
                ))}
              </select>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
                No audit log entries match this filter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredAuditLogs.map((log) => {
                  const actor = profilesById[log.actor_id];
                  const actorMeta = getRoleMeta(log.actor_role);
                  const badge = formatAuditAction(log.action);
                  const detailEntries = Object.entries(log.details ?? {}).filter(
                    ([, val]) => val !== '' && val !== null && val !== undefined
                  );

                  return (
                    <div
                      key={log.id}
                      className="rounded-2xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">
                            @{actor?.username || 'staff'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${actorMeta.badgeClass}`}
                          >
                            {actorMeta.emoji} {actorMeta.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--hc-muted)]">
                          {timeAgo(log.created_at)}
                        </span>
                      </div>

                      <div className="text-[11px] text-[var(--hc-muted)] font-mono">
                        Target: {log.target_type} ({log.target_id})
                      </div>

                      {detailEntries.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {detailEntries.map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[11px] break-all"
                            >
                              <span className="text-[var(--hc-muted)]">{k}:</span>{' '}
                              <span className="font-medium">{String(v)}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 right-4 z-50 px-4 py-2.5 rounded-xl bg-[var(--hc-text)] text-[var(--hc-bg)] text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  highlight = false,
  onClick,
}: {
  label: string;
  value: number;
  sub: string;
  icon: React.ReactNode;
  highlight?: boolean;
  onClick?: () => void;
}) {
  const baseClass = `text-left rounded-2xl p-4 border transition space-y-1.5 ${
    highlight
      ? 'bg-rose-500/10 border-rose-500/40'
      : 'bg-[var(--hc-surface)] border-[var(--hc-border)]'
  } ${onClick ? 'hover:border-[var(--hc-accent)] cursor-pointer' : ''}`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hc-muted)]">
          {label}
        </span>
        {icon}
      </div>
      <div
        className={`text-2xl font-extrabold tracking-tight ${
          highlight ? 'text-rose-500' : 'text-[var(--hc-text)]'
        }`}
      >
        {value}
      </div>
      <p className="text-[11px] text-[var(--hc-muted)] truncate">{sub}</p>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
