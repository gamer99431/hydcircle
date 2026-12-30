'use client';

import { useEffect, useMemo, useState } from 'react';
import { Globe, Lock, Plus, Search, Users, X } from 'lucide-react';
import CircleAdminPortal from '@/components/circles/CircleAdminPortal';
import { CircleCategoryIcon } from '@/components/circles/CircleCategoryMeta';
import CircleDetailScreen from '@/components/circles/CircleDetailScreen';
import CreateCircleScreen from '@/components/circles/CreateCircleScreen';
import { MotionStage } from '@/components/Motion';
import {
  CIRCLE_CATEGORY_FILTERS,
  filterCirclesForDirectory,
  getCircleAccessState,
  type CircleCategoryFilter,
} from '@/lib/circles';
import { useAppBackLayer } from '@/lib/use-app-history';
import type {
  AppNotification,
  Circle,
  CircleAdmin,
  CircleDiscussion,
  CircleJoinRequest,
  CircleMember,
  CircleVisibility,
  PublicProfile,
} from '@/lib/types';

export interface CircleRouteRequest {
  id: string;
  circleId: string;
  openAdmin?: boolean;
}

interface CirclesViewProps {
  activeCity: string;
  cityName: string;
  currentUserId: string;
  currentUsername: string;
  circles: readonly Circle[];
  members: readonly CircleMember[];
  circleAdmins: readonly CircleAdmin[];
  joinRequests: readonly CircleJoinRequest[];
  discussions: readonly CircleDiscussion[];
  profilesById: Record<string, PublicProfile>;
  blockedIds: ReadonlySet<string>;
  nowMs: number;
  isLocalPreview?: boolean;
  routeRequest?: CircleRouteRequest | null;
  onRouteRequestHandled?: () => void;
  onOpenUserPopup: (userId: string) => void;
  onCircleCreated: (circle: Circle, creatorMember: CircleMember) => void;
  onCircleUpdated: (circle: Circle) => void;
  onCircleAdminsChanged: (
    circleId: string,
    nextAdmins: CircleAdmin[]
  ) => void;
  onVisibilityChanged: (
    circleId: string,
    nextVisibility: CircleVisibility
  ) => void;
  onJoinedPublic: (member: CircleMember) => void;
  onLeftCircle: (circleId: string, userId: string) => void;
  onApplicationSubmitted: (
    request: CircleJoinRequest,
    localAdminNotifications: AppNotification[]
  ) => void;
  onApplicationCancelled: (requestId: string) => void;
  onRequestApproved: (requestId: string) => void;
  onRequestDeclined: (requestId: string) => void;
  onMemberRemoved: (circleId: string, targetUserId: string) => void;
  onDiscussionCreated: (discussion: CircleDiscussion) => void;
  onDiscussionDeleted: (discussionId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function CirclesView({
  activeCity,
  cityName,
  currentUserId,
  currentUsername,
  circles,
  members,
  circleAdmins,
  joinRequests,
  discussions,
  profilesById,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  routeRequest = null,
  onRouteRequestHandled,
  onOpenUserPopup,
  onCircleCreated,
  onCircleUpdated,
  onCircleAdminsChanged,
  onVisibilityChanged,
  onJoinedPublic,
  onLeftCircle,
  onApplicationSubmitted,
  onApplicationCancelled,
  onRequestApproved,
  onRequestDeclined,
  onMemberRemoved,
  onDiscussionCreated,
  onDiscussionDeleted,
  onNotify,
}: CirclesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] =
    useState<CircleCategoryFilter>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);

  // Handle incoming deep-link / notification navigation (e.g. join request -> Circle Admin Portal)
  useEffect(() => {
    if (!routeRequest) return;
    const timer = window.setTimeout(() => {
      setCreateOpen(false);
      setSelectedCircleId(routeRequest.circleId);
      setAdminOpen(Boolean(routeRequest.openAdmin));
      onRouteRequestHandled?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [onRouteRequestHandled, routeRequest]);

  useAppBackLayer({
    kind: 'circle-create',
    active: createOpen,
    onClose: () => setCreateOpen(false),
  });
  useAppBackLayer({
    kind: 'circle-detail',
    active: Boolean(selectedCircleId),
    onClose: () => {
      setAdminOpen(false);
      setSelectedCircleId(null);
    },
  });
  useAppBackLayer({
    kind: 'circle-admin',
    active: Boolean(selectedCircleId && adminOpen),
    onClose: () => setAdminOpen(false),
  });

  const existingCitySlugs = useMemo(() => {
    const set = new Set<string>();
    for (const c of circles) {
      if (c.city_slug === activeCity) set.add(c.slug);
    }
    return set;
  }, [activeCity, circles]);

  const filteredCircles = useMemo(
    () =>
      filterCirclesForDirectory(circles, {
        citySlug: activeCity,
        category: categoryFilter,
        query: searchQuery,
      }),
    [activeCity, categoryFilter, circles, searchQuery]
  );

  const selectedCircle = useMemo(
    () => circles.find((c) => c.id === selectedCircleId) ?? null,
    [circles, selectedCircleId]
  );

  const selectedAccess = useMemo(
    () =>
      selectedCircle
        ? getCircleAccessState({
            circle: selectedCircle,
            userId: currentUserId,
            members,
            joinRequests,
            circleAdmins,
          })
        : null,
    [circleAdmins, currentUserId, joinRequests, members, selectedCircle]
  );

  const activeScene = createOpen
    ? 'create'
    : selectedCircle
      ? adminOpen && selectedAccess?.isAdmin
        ? `admin:${selectedCircle.id}`
        : `detail:${selectedCircle.id}`
      : 'directory';

  return (
    <MotionStage scene={activeScene} base="directory">
      {activeScene === 'directory' && (
        <section
          aria-label={`${cityName} Circles Directory`}
          data-testid="circles-directory"
          className="space-y-4"
        >
          {/* Header: Circles on left, + Create pill on right */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)]">
                Circles
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Focused communities in {cityName}
              </p>
            </div>

            <button
              type="button"
              data-testid="circles-create-btn"
              onClick={() => setCreateOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Create</span>
            </button>
          </div>

          {/* Dedicated Circle Search Bar */}
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search circles in ${cityName}...`}
              aria-label={`Search circles in ${cityName}`}
              data-testid="circles-directory-search"
              className="min-h-[42px] w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-9 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--text)]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                aria-label="Clear circle search"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Horizontal Scrollable Category Filter Pills */}
          <div
            role="tablist"
            aria-label="Circle categories"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          >
            {CIRCLE_CATEGORY_FILTERS.map((cat) => {
              const selected = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`circle-category-pill-${cat}`}
                  onClick={() => setCategoryFilter(cat)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition cursor-pointer ${
                    selected
                      ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <CircleCategoryIcon category={cat} className="h-3.5 w-3.5" />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>

          {/* Stacked List of Circles */}
          {filteredCircles.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
              <p className="text-sm font-extrabold text-[var(--text)]">
                No matching circles in {cityName}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Try another category or start a new circle for {cityName}.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {(searchQuery || categoryFilter !== 'All') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('All');
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold text-[var(--text)] cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Circle</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3" data-testid="circles-list">
              {filteredCircles.map((circle) => {
                const liveCount = Math.max(
                  circle.member_count,
                  members.filter((m) => m.circle_id === circle.id).length
                );

                return (
                  <article
                    key={circle.id}
                    data-testid={`circle-card-${circle.slug}`}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition hover:border-[var(--text)]/35 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text)]">
                            <CircleCategoryIcon category={circle.category} className="h-3 w-3" />
                            <span>{circle.category}</span>
                          </span>

                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                            {circle.visibility === 'private' ? (
                              <>
                                <Lock className="h-3 w-3" />
                                <span>Private</span>
                              </>
                            ) : (
                              <>
                                <Globe className="h-3 w-3" />
                                <span>Public</span>
                              </>
                            )}
                          </span>

                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                            <Users className="h-3 w-3" />
                            <span>
                              {liveCount} {liveCount === 1 ? 'member' : 'members'}
                            </span>
                          </span>
                        </div>

                        <h2 className="truncate text-base font-extrabold text-[var(--text)]">
                          {circle.name}
                        </h2>
                      </div>

                      <button
                        type="button"
                        data-testid={`view-circle-btn-${circle.slug}`}
                        onClick={() => {
                          setAdminOpen(false);
                          setSelectedCircleId(circle.id);
                        }}
                        className="shrink-0 inline-flex min-h-[36px] items-center justify-center rounded-full border border-[var(--text)] bg-[var(--text)] px-3.5 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
                      >
                        View Circle
                      </button>
                    </div>

                    <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                      {circle.description}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeScene === 'create' && (
        <CreateCircleScreen
          activeCity={activeCity}
          cityName={cityName}
          currentUserId={currentUserId}
          existingSlugs={existingCitySlugs}
          isLocalPreview={isLocalPreview}
          onBack={() => setCreateOpen(false)}
          onCreated={(createdCircle, creatorMember) => {
            onCircleCreated(createdCircle, creatorMember);
            setCreateOpen(false);
            setAdminOpen(false);
            setSelectedCircleId(createdCircle.id);
          }}
          onNotify={onNotify}
        />
      )}

      {selectedCircle && activeScene === `detail:${selectedCircle.id}` && (
        <CircleDetailScreen
          circle={selectedCircle}
          currentUserId={currentUserId}
          currentUsername={currentUsername}
          members={members}
          circleAdmins={circleAdmins}
          joinRequests={joinRequests}
          discussions={discussions}
          profilesById={profilesById}
          blockedIds={blockedIds}
          nowMs={nowMs}
          isLocalPreview={isLocalPreview}
          onBack={() => {
            setAdminOpen(false);
            setSelectedCircleId(null);
          }}
          onOpenAdmin={() => setAdminOpen(true)}
          onOpenUserPopup={onOpenUserPopup}
          onJoinedPublic={onJoinedPublic}
          onLeftCircle={onLeftCircle}
          onApplicationSubmitted={onApplicationSubmitted}
          onApplicationCancelled={onApplicationCancelled}
          onDiscussionCreated={onDiscussionCreated}
          onDiscussionDeleted={onDiscussionDeleted}
          onNotify={onNotify}
        />
      )}

      {selectedCircle &&
        selectedAccess?.isAdmin &&
        activeScene === `admin:${selectedCircle.id}` && (
          <CircleAdminPortal
            circle={selectedCircle}
            currentUserId={currentUserId}
            currentUsername={currentUsername}
            members={members}
            circleAdmins={circleAdmins}
            joinRequests={joinRequests}
            profilesById={profilesById}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onBack={() => setAdminOpen(false)}
            onOpenUserPopup={onOpenUserPopup}
            onCircleUpdated={onCircleUpdated}
            onCircleAdminsChanged={onCircleAdminsChanged}
            onVisibilityChanged={onVisibilityChanged}
            onRequestApproved={onRequestApproved}
            onRequestDeclined={onRequestDeclined}
            onMemberRemoved={onMemberRemoved}
            onNotify={onNotify}
          />
        )}
    </MotionStage>
  );
}
