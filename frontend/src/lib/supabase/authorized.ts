// Functions in this file use a signed-in server-suitable Supabase client to access data
// As a result, requests are dynamic (they will typically require cookies for the client)

import { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../sb_databaseModels';
import { logToDb } from '../utils';

/**
 * Fetch the profiles for the given ids, in the order of `ids`. Ids without a
 * visible profile are skipped.
 */
export const getPeople_Authed = async (
  ids: string[],
  client: SupabaseClient<Database>
) => {
  const query = client
    .from('profiles')
    .select('id, firstname, lastname, bio, avatar_url, updated_at')
    .in('id', ids);

  const { data, error } = await query;
  if (error) {
    await logToDb('error', 'Failed to fetch people profiles', 'db/authorized', {
      userId: await client.auth
        .getUser()
        .then(({ data, error }) => (error ? undefined : data.user?.id)),
      context: { message: error.message, code: error.code }
    });
    throw error;
  }

  // `.in()` does not return rows in the order of its list.
  const position = new Map(ids.map((id, idx) => [id, idx]));
  const ordered = [...data].sort(
    (a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0)
  );

  return ordered.map((person) => {
    const avatarUrl = person.avatar_url
      ? getAvatarPublicUrl(person.avatar_url, client)
      : null;
    return {
      id: person.id,
      firstName: person.firstname,
      lastName: person.lastname,
      description:
        person.bio ?? 'This presenter has not provided a description',
      image: avatarUrl,
      updated_at: person.updated_at
    };
  });
};

/**
 * Get the public URL for an avatar image
 * @param avatarUrl The avatar URL from the database
 * @returns The public URL for the avatar image
 *
 * This function does not perform network requests, so does not require caching
 * It also does not guarantee the URL is accessible or that the file exists
 */
const getAvatarPublicUrl = (
  avatarUrl: string | null,
  client: SupabaseClient
) => {
  if (avatarUrl === null) {
    return null;
  }

  const {
    data: { publicUrl }
  } = client.storage.from('avatars').getPublicUrl(avatarUrl);
  return publicUrl;
};
