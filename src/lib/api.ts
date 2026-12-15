import { PHOTO_BUCKET, supabase } from './supabase';
import type { PhotoCard, Profile, ProfileLayout, ProfilePhoto, ProfileStats } from './types';

const PROFILE_COLS = 'id, username, display_name, bio, avatar_photo_id, profile_layout';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Adds short-lived signed URLs so private images can be displayed. */
export async function withImageUrls<T extends PhotoCard>(cards: T[]): Promise<T[]> {
  if (cards.length === 0) return cards;
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(cards.map((c) => c.storagePath), 60 * 60);
  if (error) throw new Error(error.message);
  const byPath = new Map(data.map((d) => [d.path, d.signedUrl]));
  return cards.map((c) => ({ ...c, imageUrl: byPath.get(c.storagePath) ?? undefined }));
}

// ---------------------------------------------------------------- profiles

export async function createProfile(id: string, username: string, displayName: string) {
  const { error } = await supabase
    .from('profiles')
    .insert({ id, username: username.toLowerCase(), display_name: displayName || null });
  if (error) {
    if (error.code === '23505') throw new Error('That username is taken.');
    if (error.code === '23514') throw new Error('Use 3–20 letters, numbers or underscores.');
    throw new Error(error.message);
  }
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  return check(
    await supabase.from('profiles').select(PROFILE_COLS).eq('username', username.toLowerCase()).maybeSingle(),
  );
}

// ---------------------------------------------------------------- friends

export type FriendRow = { profile: Profile; status: 'pending' | 'accepted'; incoming: boolean };

export async function listFriendships(myId: string): Promise<FriendRow[]> {
  const rows = check(
    await supabase
      .from('friendships')
      .select(
        `status, requester_id, addressee_id,
         requester:profiles!friendships_requester_id_fkey(${PROFILE_COLS}),
         addressee:profiles!friendships_addressee_id_fkey(${PROFILE_COLS})`,
      )
      .order('created_at', { ascending: false }),
  ) as any[];
  return rows.map((r) => {
    const incoming = r.addressee_id === myId;
    return { profile: incoming ? r.requester : r.addressee, status: r.status, incoming };
  });
}

export async function listFriends(myId: string): Promise<Profile[]> {
  return (await listFriendships(myId)).filter((f) => f.status === 'accepted').map((f) => f.profile);
}

export async function sendFriendRequest(myId: string, username: string) {
  const other = await getProfileByUsername(username.replace(/^@/, ''));
  if (!other) throw new Error('No one has that username.');
  if (other.id === myId) throw new Error("That's you!");
  const { error } = await supabase.from('friendships').insert({ requester_id: myId, addressee_id: other.id });
  if (error?.code === '23505') throw new Error('You already have a request with this person.');
  if (error) throw new Error(error.message);
}

export async function acceptFriend(myId: string, otherId: string) {
  check(
    await supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('requester_id', otherId)
      .eq('addressee_id', myId)
      .select(),
  );
}

export async function removeFriend(myId: string, otherId: string) {
  check(
    await supabase
      .from('friendships')
      .delete()
      .or(
        `and(requester_id.eq.${myId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${myId})`,
      )
      .select(),
  );
}

export async function blockUser(myId: string, otherId: string) {
  check(await supabase.from('blocks').insert({ blocker_id: myId, blocked_id: otherId }).select());
}

// ---------------------------------------------------------------- photos

const PHOTO_SELECT = `photo_id, status,
  subject:profiles!photo_subjects_subject_id_fkey(${PROFILE_COLS}),
  photo:photos!inner(id, storage_path, taken_at, source, created_at,
    photographer:profiles!photos_photographer_id_fkey(${PROFILE_COLS}))`;

function toProfilePhoto(r: any): ProfilePhoto {
  return {
    photoId: r.photo.id,
    storagePath: r.photo.storage_path,
    takenAt: r.photo.taken_at,
    source: r.photo.source,
    photographer: r.photo.photographer,
    subject: r.subject,
  };
}

/** Approved photos of one person: their profile. */
export async function getProfilePhotos(subjectId: string): Promise<ProfilePhoto[]> {
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .eq('subject_id', subjectId)
      .eq('status', 'approved')
      .order('decided_at', { ascending: false })
      .limit(90),
  ) as any[];
  return withImageUrls(rows.map(toProfilePhoto));
}

/** Photos waiting for me to approve or decline. */
export async function getPendingForMe(myId: string): Promise<ProfilePhoto[]> {
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .eq('subject_id', myId)
      .eq('status', 'pending'),
  ) as any[];
  return withImageUrls(rows.map(toProfilePhoto));
}

/** Newest approved photos on my friends' profiles. */
export async function getFeed(myId: string): Promise<ProfilePhoto[]> {
  const friends = await listFriends(myId);
  if (friends.length === 0) return [];
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .in(
        'subject_id',
        friends.map((f) => f.id),
      )
      .eq('status', 'approved')
      .order('decided_at', { ascending: false })
      .limit(50),
  ) as any[];
  return withImageUrls(rows.map(toProfilePhoto));
}

/**
 * Approve, decline, or remove a photo of me. When nobody tagged wants the
 * photo any more, the server marks it deleted and we delete the image file.
 */
export async function decidePhoto(photoId: string, decision: 'approved' | 'declined' | 'removed') {
  const { data, error } = await supabase.rpc('decide_photo', { p_photo_id: photoId, p_decision: decision });
  if (error) throw new Error(error.message);
  if (typeof data === 'string' && data) {
    await supabase.storage.from(PHOTO_BUCKET).remove([data]);
  }
}

export async function reportPhoto(myId: string, photoId: string, reason: string) {
  check(await supabase.from('reports').insert({ reporter_id: myId, photo_id: photoId, reason }).select());
}

// ---------------------------------------------------------------- profile details

export async function getProfileStats(userId: string): Promise<ProfileStats> {
  const { data, error } = await supabase.rpc('profile_stats', { p_user_id: userId });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as ProfileStats | undefined;
  return row ?? { photos_of: 0, friends: 0, photos_taken: 0 };
}

/** The profile picture and who took it, or null if none is set or visible. */
export async function getAvatar(
  profile: Profile,
): Promise<{ url: string; photographer: string } | null> {
  if (!profile.avatar_photo_id) return null;
  const { data } = await supabase
    .from('photos')
    .select(`storage_path, photographer:profiles!photos_photographer_id_fkey(username)`)
    .eq('id', profile.avatar_photo_id)
    .maybeSingle();
  if (!data) return null;
  const { data: signed } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(data.storage_path, 60 * 60);
  if (!signed) return null;
  return { url: signed.signedUrl, photographer: (data.photographer as any)?.username ?? '' };
}

export async function updateProfile(
  myId: string,
  changes: {
    display_name?: string | null;
    bio?: string | null;
    avatar_photo_id?: string | null;
    profile_layout?: ProfileLayout;
  },
) {
  const { error } = await supabase.from('profiles').update(changes).eq('id', myId);
  if (error) throw new Error(error.message);
}
