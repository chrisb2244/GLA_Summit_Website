import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../sb_databaseModels';

vi.mock('../utils', () => ({ logToDb: vi.fn() }));

import { getPeople_Authed } from './authorized';

const row = (id: string) => ({
  id,
  firstname: `First ${id}`,
  lastname: `Last ${id}`,
  bio: null,
  avatar_url: null,
  updated_at: '2026-01-01T00:00:00Z'
});

const clientReturning = (rows: ReturnType<typeof row>[]) =>
  ({
    from: () => ({
      select: () => ({ in: async () => ({ data: rows, error: null }) })
    })
  }) as unknown as SupabaseClient<Database>;

describe('getPeople_Authed', () => {
  it('returns people in the order of the requested ids, not the query order', async () => {
    const people = await getPeople_Authed(
      ['c', 'a', 'b'],
      clientReturning([row('a'), row('b'), row('c')])
    );
    expect(people.map((p) => p.id)).toEqual(['c', 'a', 'b']);
  });

  it('keeps the order when some ids have no visible profile', async () => {
    const people = await getPeople_Authed(
      ['c', 'hidden', 'a'],
      clientReturning([row('a'), row('c')])
    );
    expect(people.map((p) => p.id)).toEqual(['c', 'a']);
  });
});
