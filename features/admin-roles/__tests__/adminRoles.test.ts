// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CircleAdminManager,
  RoleBadge,
  ROLE_BADGE_CLASS,
  getCircleAdmins,
  getCircleMemberRoleBadge,
  getPlatformRoleBadge,
  getRoleLabel,
  grantCircleAdmin,
  isPlatformFounderRole,
  resolveScopedRole,
  revokeCircleAdmin,
} from '../index';
import type { Circle, CircleAdmin, PublicProfile } from '@/lib/types';

const EXPECTED_BADGE_CLASS =
  'inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white border border-white/35 rounded-[3px] bg-transparent leading-none';

describe('RoleBadge', () => {
  test('uses the exact plain monochrome classes for Founder and Admin', () => {
    expect(ROLE_BADGE_CLASS).toBe(EXPECTED_BADGE_CLASS);

    const founderHtml = renderToStaticMarkup(
      createElement(RoleBadge, { role: 'Founder' })
    );
    expect(founderHtml).toContain(`class="${EXPECTED_BADGE_CLASS}"`);
    expect(founderHtml).toContain('>Founder</span>');
    expect(founderHtml).not.toMatch(/emoji|amber|emerald|gradient/i);

    const adminHtml = renderToStaticMarkup(
      createElement(RoleBadge, { role: 'Admin' })
    );
    expect(adminHtml).toContain(`class="${EXPECTED_BADGE_CLASS}"`);
    expect(adminHtml).toContain('>Admin</span>');
    expect(adminHtml).not.toMatch(/emoji|amber|emerald|gradient/i);
  });

  test('renders nothing for Member, null, and undefined', () => {
    expect(
      renderToStaticMarkup(createElement(RoleBadge, { role: 'Member' }))
    ).toBe('');
    expect(
      renderToStaticMarkup(createElement(RoleBadge, { role: null }))
    ).toBe('');
    expect(
      renderToStaticMarkup(createElement(RoleBadge, { role: undefined }))
    ).toBe('');
  });
});

describe('resolveScopedRole and scoped role helpers', () => {
  test('platform founder is Founder; co-founder/admin map to Admin; member maps to null', () => {
    expect(isPlatformFounderRole('founder', 'someone')).toBe(true);
    expect(isPlatformFounderRole('member', '@LuffyXroy')).toBe(true);
    expect(isPlatformFounderRole('member', 'not_founder')).toBe(false);

    expect(getPlatformRoleBadge('founder', 'someone')).toBe('Founder');
    expect(getPlatformRoleBadge('co_founder', 'someone')).toBe('Admin');
    expect(getPlatformRoleBadge('admin', 'someone')).toBe('Admin');
    expect(getPlatformRoleBadge('member', 'someone')).toBeNull();
    expect(getRoleLabel('founder')).toBe('Founder');
    expect(getRoleLabel('co_founder')).toBe('Co-Founder');
    expect(getRoleLabel('admin')).toBe('Admin');
    expect(getRoleLabel('member')).toBe('Member');
  });

  test('circle creator is Founder only inside the exact circle', () => {
    expect(
      resolveScopedRole({
        isCircleCreator: true,
        context: { circleId: 'circle-a', surface: 'circle' },
      })
    ).toBe('Founder');
    expect(
      resolveScopedRole({
        isCircleCreator: true,
        context: { circleId: 'circle-b', scopeCircleId: 'circle-a' },
      })
    ).toBeNull();
    expect(
      resolveScopedRole({
        isCircleCreator: true,
        context: { surface: 'global-feed' },
      })
    ).toBeNull();
    expect(resolveScopedRole({ isCircleCreator: true })).toBeNull();
  });

  test('delegated circle admin is Admin only inside the matching circle', () => {
    const circleAdmins: CircleAdmin[] = [
      {
        id: 'ca-1',
        circle_id: 'circle-a',
        user_id: 'delegated-user',
        granted_by: 'creator-user',
        created_at: '2026-12-26T08:00:00.000Z',
      },
    ];
    const circleA = {
      id: 'circle-a',
      created_by: 'creator-user',
    } as Circle;
    const circleB = {
      id: 'circle-b',
      created_by: 'other-creator',
    } as Circle;
    const profile = {
      role: 'member',
      username: 'delegated_user',
    } as PublicProfile;

    expect(
      getCircleMemberRoleBadge({
        circle: circleA,
        memberUserId: 'delegated-user',
        profile,
        circleAdmins,
      })
    ).toBe('Admin');
    expect(
      getCircleMemberRoleBadge({
        circle: circleB,
        memberUserId: 'delegated-user',
        profile,
        circleAdmins,
      })
    ).toBeNull();
    expect(
      resolveScopedRole({
        isCircleAdmin: true,
        context: { circleId: 'circle-a', surface: 'feed' },
      })
    ).toBeNull();
    expect(
      resolveScopedRole({
        isCircleAdmin: true,
        context: { circleId: 'circle-b', adminCircleId: 'circle-a' },
      })
    ).toBeNull();
    expect(
      resolveScopedRole({
        isCircleAdmin: true,
        context: 'global-feed',
      })
    ).toBeNull();
    expect(
      resolveScopedRole({
        isCircleAdmin: true,
        context: 'circle:circle-a',
      })
    ).toBe('Admin');
  });

  test('CircleAdminManager is exported from the module index', () => {
    expect(typeof CircleAdminManager).toBe('function');
  });
});

describe('circle admin service', () => {
  function makeFakeClient() {
    const calls: Array<Record<string, unknown>> = [];
    const rows: CircleAdmin[] = [
      {
        id: 'ca-1',
        circle_id: 'circle-a',
        user_id: 'user-1',
        granted_by: 'creator-user',
        created_at: '2026-12-26T08:00:00.000Z',
      },
    ];

    const client = {
      from(table: string) {
        calls.push({ op: 'from', table });
        return {
          select(columns: string) {
            calls.push({ op: 'select', columns });
            const filters: Array<[string, unknown]> = [];
            const builder = {
              eq(column: string, value: unknown) {
                filters.push([column, value]);
                return builder;
              },
              order: async (column: string, options: unknown) => {
                calls.push({ op: 'order', column, options, filters });
                return { data: rows.filter((row) => row.circle_id === 'circle-a'), error: null };
              },
            };
            return builder;
          },
          upsert(payload: Record<string, unknown>, options: unknown) {
            calls.push({ op: 'upsert', payload, options });
            return {
              select: (columns: string) => ({
                single: async () => {
                  calls.push({ op: 'single', columns });
                  return {
                    data: {
                      id: 'ca-2',
                      created_at: '2026-12-30T00:00:00.000Z',
                      ...payload,
                    },
                    error: null,
                  };
                },
              }),
            };
          },
          delete() {
            calls.push({ op: 'delete' });
            const filters: Array<[string, unknown]> = [];
            const builder = {
              eq(column: string, value: unknown) {
                filters.push([column, value]);
                return builder;
              },
              then: (resolve: (value: unknown) => void) => {
                calls.push({ op: 'delete-filters', filters });
                resolve({ error: null });
              },
            };
            return builder;
          },
        };
      },
    } as unknown as SupabaseClient;

    return { client, calls };
  }

  test('getCircleAdmins queries by exact circle id', async () => {
    const { client, calls } = makeFakeClient();
    const rows = await getCircleAdmins('circle-a', client);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.circle_id).toBe('circle-a');
    expect(calls).toContainEqual({
      op: 'order',
      column: 'created_at',
      options: { ascending: true },
      filters: [['circle_id', 'circle-a']],
    });
  });

  test('grantCircleAdmin upserts scoped circle_admin row', async () => {
    const { client, calls } = makeFakeClient();
    const saved = await grantCircleAdmin(
      { circleId: 'circle-a', userId: 'user-2', grantedBy: 'creator-user' },
      undefined,
      undefined,
      client
    );
    expect(saved.circle_id).toBe('circle-a');
    expect(saved.user_id).toBe('user-2');
    expect(calls).toContainEqual({
      op: 'upsert',
      payload: {
        circle_id: 'circle-a',
        user_id: 'user-2',
        granted_by: 'creator-user',
      },
      options: { onConflict: 'circle_id,user_id' },
    });
  });

  test('revokeCircleAdmin deletes by exact circle id and user id', async () => {
    const { client, calls } = makeFakeClient();
    await revokeCircleAdmin('circle-a', 'user-2', client);
    expect(calls).toContainEqual({
      op: 'delete-filters',
      filters: [
        ['circle_id', 'circle-a'],
        ['user_id', 'user-2'],
      ],
    });
  });
});
