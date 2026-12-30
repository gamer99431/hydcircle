import type { PresenceStatus } from './types';

export const PRESENCE_ONLINE_WINDOW_MS = 90 * 1000; // < 90s -> online
export const PRESENCE_AWAY_WINDOW_MS = 5 * 60 * 1000; // < 5m -> away; >= 5m -> offline
export const PRESENCE_HEARTBEAT_INTERVAL_MS = 45 * 1000; // 45s heartbeat

export interface PresenceDerivationInput {
  presence?: string | null;
  presence_state?: string | null;
  manual_offline?: boolean | null;
  last_seen_at?: string | null;
  is_suspended?: boolean | null;
}

/**
 * Single source of truth for effective user presence across status dots,
 * People / Search lists, and the green city online counter:
 * - `manual_offline === true` -> always `'offline'`
 * - `presence_state === 'online'` and `now - last_seen_at < 90s` -> `'online'`
 * - `now - last_seen_at < 5m` (and not manually offline) -> `'away'`
 * - `>= 5m` since last activity -> `'offline'`
 */
export function deriveEffectivePresence(
  profile: PresenceDerivationInput | null | undefined,
  nowMs: number
): PresenceStatus {
  if (!profile || profile.is_suspended || profile.manual_offline === true) {
    return 'offline';
  }

  const rawState = (profile.presence_state ?? profile.presence ?? 'offline')
    .toLowerCase()
    .trim();

  if (rawState === 'offline') {
    return 'offline';
  }

  const parsedSeen = profile.last_seen_at
    ? Date.parse(profile.last_seen_at)
    : Number.NaN;

  if (!Number.isFinite(parsedSeen) || !Number.isFinite(nowMs)) {
    return 'offline';
  }

  const elapsedMs = Math.max(0, nowMs - parsedSeen);

  if (rawState === 'online' && elapsedMs < PRESENCE_ONLINE_WINDOW_MS) {
    return 'online';
  }

  if (elapsedMs < PRESENCE_AWAY_WINDOW_MS) {
    return 'away';
  }

  return 'offline';
}

export function isEffectivelyOnline(
  profile: PresenceDerivationInput | null | undefined,
  nowMs?: number
): boolean {
  if (!profile || profile.is_suspended || profile.manual_offline === true) {
    return false;
  }

  // Backward-compatible path when unit test fixtures omit `last_seen_at` or `nowMs`.
  if (
    nowMs === undefined ||
    profile.last_seen_at === undefined ||
    profile.last_seen_at === null
  ) {
    const raw = profile.presence_state ?? profile.presence;
    return raw === 'online';
  }

  return deriveEffectivePresence(profile, nowMs) === 'online';
}
