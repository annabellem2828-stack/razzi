import { forgetAccount } from './accounts';
import { AVATAR_BUCKET, PHOTO_BUCKET, supabase } from './supabase';
import type { ChatSummary, Comment, Message, PhotoCard, Profile, ProfileLayout, ProfilePhoto, ProfileStats, Relationship } from './types';

const PROFILE_COLS = 'id, username, display_name, bio, avatar_path, profile_layout, is_private, account_type';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Adds short-lived signed URLs so private images can be displayed. */
export async function withImageUrls<T extends PhotoCard>(cards: T[]): Promise<T[]> {
  if (cards.length === 0) return cards;
  const paths = cards.flatMap((c) => (c.posterPath ? [c.storagePath, c.posterPath] : [c.storagePath]));
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  if (error) throw new Error(error.message);
  const byPath = new Map(data.map((d) => [d.path, d.signedUrl]));
  return cards.map((c) =>
    c.mediaType === 'video'
      ? {
          ...c,
          imageUrl: (c.posterPath && byPath.get(c.posterPath)) || undefined,
          videoUrl: byPath.get(c.storagePath) ?? undefined,
        }
      : { ...c, imageUrl: byPath.get(c.storagePath) ?? undefined },
  );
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

// ---------------------------------------------------------------- follows

export type FollowState = {
  /** People I follow (accepted). I can snap them. */
  following: Profile[];
  /** People who follow me (accepted). */
  followers: Profile[];
  /** People asking to follow my private account. */
  requests: Profile[];
  /** My requests waiting on private accounts. */
  requested: Profile[];
  /** Followers I don't follow (or haven't asked to) yet. */
  followBack: Profile[];
};

export async function getFollowState(myId: string): Promise<FollowState> {
  const rows = check(
    await supabase
      .from('follows')
      .select(
        `status, follower_id, followee_id,
         follower:profiles!follows_follower_id_fkey(${PROFILE_COLS}),
         followee:profiles!follows_followee_id_fkey(${PROFILE_COLS})`,
      )
      .order('created_at', { ascending: false }),
  ) as any[];
  const out: FollowState = { following: [], followers: [], requests: [], requested: [], followBack: [] };
  for (const r of rows) {
    if (r.follower_id === myId) (r.status === 'accepted' ? out.following : out.requested).push(r.followee);
    else (r.status === 'accepted' ? out.followers : out.requests).push(r.follower);
  }
  const mine = new Set([...out.following, ...out.requested].map((p) => p.id));
  out.followBack = out.followers.filter((p) => !mine.has(p.id));
  return out;
}

/** People I can tag in a photo: everyone I follow. */
export async function listSnappable(myId: string): Promise<Profile[]> {
  return (await getFollowState(myId)).following;
}

/** Follows someone. Instant for public accounts, a request for private ones. */
export async function follow(myId: string, otherId: string): Promise<'accepted' | 'pending'> {
  if (otherId === myId) throw new Error("That's you!");
  const { data, error } = await supabase
    .from('follows')
    .insert({ follower_id: myId, followee_id: otherId })
    .select('status')
    .single();
  if (error?.code === '23505') throw new Error('You already follow or asked to follow this person.');
  if (error) throw new Error(error.message);
  return data.status;
}

export async function followByUsername(myId: string, username: string) {
  const other = await getProfileByUsername(username.replace(/^@/, ''));
  if (!other) throw new Error('No one has that username.');
  return follow(myId, other.id);
}

export async function acceptFollower(myId: string, followerId: string) {
  check(
    await supabase
      .from('follows')
      .update({ status: 'accepted' })
      .eq('follower_id', followerId)
      .eq('followee_id', myId)
      .select(),
  );
}

/** Declines a request or removes a follower. */
export async function removeFollower(myId: string, followerId: string) {
  check(await supabase.from('follows').delete().eq('follower_id', followerId).eq('followee_id', myId).select());
}

/** Unfollows, or cancels a pending request. */
export async function unfollow(myId: string, otherId: string) {
  check(await supabase.from('follows').delete().eq('follower_id', myId).eq('followee_id', otherId).select());
}

/** How I relate to another person, for their profile's Follow button. */
export async function getRelation(myId: string, otherId: string): Promise<'none' | 'pending' | 'accepted'> {
  const { data } = await supabase
    .from('follows')
    .select('status')
    .eq('follower_id', myId)
    .eq('followee_id', otherId)
    .maybeSingle();
  return (data?.status as 'pending' | 'accepted') ?? 'none';
}

export async function blockUser(myId: string, otherId: string) {
  check(await supabase.from('blocks').insert({ blocker_id: myId, blocked_id: otherId }).select());
}

export async function listBlocked(myId: string): Promise<Profile[]> {
  const rows = check(
    await supabase.from('blocks').select(`blocked:profiles!blocks_blocked_id_fkey(${PROFILE_COLS})`).eq('blocker_id', myId),
  ) as unknown as { blocked: Profile }[];
  return rows.map((r) => r.blocked).filter(Boolean);
}

export async function unblockUser(myId: string, otherId: string) {
  check(await supabase.from('blocks').delete().eq('blocker_id', myId).eq('blocked_id', otherId));
}

// ---------------------------------------------------------------- photos

const PHOTO_SELECT = `photo_id, status, hide_caption,
  subject:profiles!photo_subjects_subject_id_fkey(${PROFILE_COLS}),
  photo:photos!inner(id, photographer_id, storage_path, media_type, poster_path, duration_ms, taken_at, source, caption, created_at, filter, silent,
    photographer:profiles!photos_photographer_id_fkey(${PROFILE_COLS}))`;

function toProfilePhoto(r: any): ProfilePhoto {
  return {
    photoId: r.photo.id,
    storagePath: r.photo.storage_path,
    mediaType: r.photo.media_type === 'video' ? 'video' : 'image',
    durationMs: r.photo.duration_ms ?? null,
    posterPath: r.photo.poster_path ?? null,
    film: r.photo.filter === 'film',
    silent: !!r.photo.silent,
    takenAt: r.photo.taken_at,
    source: r.photo.source,
    // The person in it may have added it to their profile without the caption.
    caption: r.hide_caption ? null : (r.photo.caption ?? null),
    photographer: r.photo.photographer,
    subject: r.subject,
  };
}

/**
 * Photos a person took that made it onto someone's profile ("Taken by me").
 * One card per photo, captioned with the first person who approved it.
 */
export async function getTakenBy(photographerId: string): Promise<ProfilePhoto[]> {
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .eq('photo.photographer_id', photographerId)
      .eq('status', 'approved')
      .order('decided_at', { ascending: false })
      .limit(90),
  ) as any[];
  const seen = new Set<string>();
  const unique = rows.filter((r) => !seen.has(r.photo_id) && seen.add(r.photo_id));
  return withImageUrls(unique.map(toProfilePhoto));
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

/** Newest approved photos on the profiles of people I follow. */
export async function getFeed(myId: string): Promise<ProfilePhoto[]> {
  const following = await listSnappable(myId);
  if (following.length === 0) return [];
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .in(
        'subject_id',
        following.map((f) => f.id),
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
/**
 * Deletes your account and everything that goes with it (see the
 * delete-account Edge Function), then signs you out.
 */
export async function deleteAccount() {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) {
    // The function's own message, when it sent one.
    let message = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) message = body.error;
    } catch {}
    throw new Error(message);
  }
  const { data: me } = await supabase.auth.getSession();
  if (me.session) await forgetAccount(me.session.user.id);
  await supabase.auth.signOut();
}

export async function decidePhoto(photoId: string, decision: 'approved' | 'declined' | 'removed') {
  const { data, error } = await supabase.rpc('decide_photo', { p_photo_id: photoId, p_decision: decision });
  if (error) throw new Error(error.message);
  if (typeof data === 'string' && data) {
    // A video's still frame is stored beside it, named after it.
    const files = /\.(mp4|mov)$/i.test(data) ? [data, `${data}.jpg`] : [data];
    await supabase.storage.from(PHOTO_BUCKET).remove(files);
  }
}

/** Add a photo of you to your profile, optionally without the photographer's caption. */
export async function approvePhoto(photoId: string, hideCaption: boolean) {
  check(await supabase.rpc('approve_photo', { p_photo_id: photoId, p_hide_caption: hideCaption }));
}

export async function reportPhoto(myId: string, photoId: string, reason: string) {
  check(await supabase.from('reports').insert({ reporter_id: myId, photo_id: photoId, reason }).select());
}

// ---------------------------------------------------------------- profile details

export async function getProfileStats(userId: string): Promise<ProfileStats> {
  const { data, error } = await supabase.rpc('profile_stats', { p_user_id: userId });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as ProfileStats | undefined;
  return row ?? { photos_of: 0, followers: 0, following: 0, photos_taken: 0 };
}

/** A short-lived link to someone's profile picture, or null if they haven't set one. */
export async function getAvatarUrl(profile: Profile): Promise<string | null> {
  if (!profile.avatar_path) return null;
  const { data } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(profile.avatar_path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** Uploads a new profile picture (already cropped and resized) and returns its path. */
export async function uploadAvatar(myId: string, bytes: ArrayBuffer): Promise<string> {
  const path = `${myId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeAvatarFile(path: string) {
  await supabase.storage.from(AVATAR_BUCKET).remove([path]);
}

export async function updateProfile(
  myId: string,
  changes: {
    display_name?: string | null;
    bio?: string | null;
    avatar_path?: string | null;
    profile_layout?: ProfileLayout;
    is_private?: boolean;
    account_type?: 'person' | 'creator';
  },
) {
  const { error } = await supabase.from('profiles').update(changes).eq('id', myId);
  if (error) throw new Error(error.message);
}

/** Photos you took off your profile (newest first). Only you see these; you can put them back. */
export async function getRemovedPosts(myId: string): Promise<ProfilePhoto[]> {
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .eq('subject_id', myId)
      .eq('status', 'removed')
      .order('decided_at', { ascending: false })
      .limit(90),
  ) as any[];
  return withImageUrls(rows.map(toProfilePhoto));
}

export async function restorePhoto(photoId: string) {
  const { error } = await supabase.rpc('restore_photo', { p_photo_id: photoId });
  if (error) throw new Error(error.message);
}

/** One photo as it appears on one person's profile (null if it's gone or you can't see it). */
export async function getPhoto(photoId: string, subjectId: string): Promise<ProfilePhoto | null> {
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .eq('photo_id', photoId)
      .eq('subject_id', subjectId)
      .eq('status', 'approved')
      .limit(1),
  ) as any[];
  if (!rows[0]) return null;
  const [photo] = await withImageUrls([toProfilePhoto(rows[0])]);
  return photo;
}

// ---------------------------------------------------------------- likes and comments

export type Engagement = { likes: number; likedByMe: boolean };

/** Like counts, and whether I liked each photo. */
export async function getEngagement(photoIds: string[], myId: string): Promise<Record<string, Engagement>> {
  const out: Record<string, Engagement> = {};
  for (const id of photoIds) out[id] = { likes: 0, likedByMe: false };
  if (photoIds.length === 0) return out;
  const rows = check(await supabase.from('likes').select('photo_id, user_id').in('photo_id', photoIds)) as {
    photo_id: string;
    user_id: string;
  }[];
  for (const r of rows) {
    out[r.photo_id].likes++;
    if (r.user_id === myId) out[r.photo_id].likedByMe = true;
  }
  return out;
}

export async function setLiked(photoId: string, myId: string, liked: boolean) {
  const res = liked
    ? await supabase.from('likes').insert({ photo_id: photoId, user_id: myId })
    : await supabase.from('likes').delete().eq('photo_id', photoId).eq('user_id', myId);
  if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
}

/** Everyone who liked a photo, newest first. */
export async function listLikers(photoId: string): Promise<Profile[]> {
  const rows = check(
    await supabase
      .from('likes')
      .select(`created_at, user:profiles!likes_user_id_fkey(${PROFILE_COLS})`)
      .eq('photo_id', photoId)
      .order('created_at', { ascending: false })
      .limit(500),
  ) as any[];
  return rows.map((r) => r.user);
}

export async function listComments(photoId: string): Promise<Comment[]> {
  const rows = check(
    await supabase
      .from('comments')
      .select(`id, body, created_at, author:profiles!comments_user_id_fkey(${PROFILE_COLS})`)
      .eq('photo_id', photoId)
      .order('created_at', { ascending: true })
      .limit(200),
  ) as any[];
  return rows.map((r) => ({ id: r.id, body: r.body, createdAt: r.created_at, author: r.author }));
}

export async function addComment(photoId: string, myId: string, body: string) {
  check(await supabase.from('comments').insert({ photo_id: photoId, user_id: myId, body: body.trim() }).select());
}

export async function deleteComment(commentId: string) {
  check(await supabase.from('comments').delete().eq('id', commentId).select());
}

// ---------------------------------------------------------- you & them, chat

export async function getRelationship(otherId: string): Promise<Relationship> {
  const rows = check(await supabase.rpc('relationship_stats', { p_other: otherId })) as
    | { they_snapped_me: number; i_snapped_them: number; first_snap: string | null }[]
    | null;
  const r = rows?.[0];
  return { theySnappedMe: r?.they_snapped_me ?? 0, iSnappedThem: r?.i_snapped_them ?? 0, firstSnap: r?.first_snap ?? null };
}

export async function getProfileById(id: string): Promise<Profile | null> {
  return check(await supabase.from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle());
}

/** Chats, newest first. Someone with a razzi waiting for you shows up even before you've messaged. */
export async function listChats(myId: string): Promise<ChatSummary[]> {
  const [chatRows, pending] = await Promise.all([supabase.rpc('my_chats'), getPendingForMe(myId)]);
  type Row = { other_id: string; body: string | null; from_me: boolean; created_at: string; unread: boolean };
  const rows = [...((check(chatRows) as Row[] | null) ?? [])];
  for (const p of pending) {
    const i = rows.findIndex((r) => r.other_id === p.photographer.id);
    const row = { other_id: p.photographer.id, body: 'Razzied you · tap to approve', from_me: false, created_at: p.takenAt, unread: true };
    if (i < 0) rows.push(row);
    else rows[i] = { ...row, created_at: rows[i].created_at > p.takenAt ? rows[i].created_at : p.takenAt };
  }
  if (!rows.length) return [];
  const people = check(await supabase.from('profiles').select(PROFILE_COLS).in('id', rows.map((r) => r.other_id))) as Profile[];
  const byId = new Map(people.map((p) => [p.id, p]));
  return rows
    .filter((r) => byId.has(r.other_id))
    .map((r) => ({
      other: byId.get(r.other_id)!,
      body: r.body ?? 'You’re now friends. Say hi!',
      fromMe: r.from_me,
      createdAt: r.created_at,
      unread: r.unread,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listMessages(myId: string, otherId: string): Promise<Message[]> {
  return check(
    await supabase
      .from('messages')
      .select('id, sender_id, recipient_id, body, created_at')
      .or(`and(sender_id.eq.${myId},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${myId})`)
      .order('created_at', { ascending: true })
      .limit(500),
  ) as Message[];
}

/** Remembers that you've seen this chat, for the unread markers. */
export async function markChatRead(otherId: string) {
  check(await supabase.rpc('mark_chat_read', { p_other: otherId }));
}

export async function sendMessage(myId: string, otherId: string, body: string): Promise<Message> {
  return check(
    await supabase
      .from('messages')
      .insert({ sender_id: myId, recipient_id: otherId, body: body.trim() })
      .select('id, sender_id, recipient_id, body, created_at')
      .single(),
  ) as Message;
}

export async function unsendMessage(id: string) {
  check(await supabase.from('messages').delete().eq('id', id));
}

/** Calls onNew for each message sent to me by otherId while the chat is open. Returns a stop function. */
export function watchMessages(myId: string, otherId: string, onNew: (m: Message) => void): () => void {
  const channel = supabase
    .channel(`chat:${myId}:${otherId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_id=eq.${myId}` },
      (payload) => {
        const m = payload.new as Message;
        if (m.sender_id === otherId) onNew(m);
      },
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------- search

export type SearchResult = Profile & { i_follow: boolean; followers: number };

/** People matching a name or @username. An empty search suggests people your follows follow. */
export async function searchProfiles(query: string): Promise<SearchResult[]> {
  return (check(await supabase.rpc('search_profiles', { p_query: query })) ?? []) as SearchResult[];
}

// ---------------------------------------------------------------- saved posts

export async function getSavedIds(myId: string): Promise<Set<string>> {
  const rows = check(await supabase.from('saves').select('photo_id').eq('user_id', myId)) as { photo_id: string }[];
  return new Set(rows.map((r) => r.photo_id));
}

export async function setSaved(photoId: string, myId: string, saved: boolean) {
  if (saved) check(await supabase.from('saves').insert({ user_id: myId, photo_id: photoId }));
  else check(await supabase.from('saves').delete().eq('user_id', myId).eq('photo_id', photoId));
}

/** Your saved posts, newest save first. Only you can see these. */
export async function getSavedPosts(myId: string): Promise<ProfilePhoto[]> {
  const saves = check(
    await supabase.from('saves').select('photo_id, created_at').eq('user_id', myId).order('created_at', { ascending: false }),
  ) as { photo_id: string }[];
  if (!saves.length) return [];
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .in('photo_id', saves.map((x) => x.photo_id))
      .eq('status', 'approved')
      .is('photo.deleted_at', null),
  ) as any[];
  const byPhoto = new Map<string, ProfilePhoto>();
  for (const r of rows.map(toProfilePhoto)) if (!byPhoto.has(r.photoId)) byPhoto.set(r.photoId, r);
  return withImageUrls(saves.map((x) => byPhoto.get(x.photo_id)).filter((x): x is ProfilePhoto => !!x));
}

// ---------------------------------------------------------------- decline notices

export type Decline = {
  photoId: string;
  photographer: Profile;
  subject: Profile;
  /** declined, or approved (someone added your razzi to their profile). */
  status: 'declined' | 'approved';
  decidedAt: string;
};

/**
 * Updates on razzis between you and others: declines both ways, and when someone
 * adds a razzi you took to their profile.
 */
export async function getDeclines(otherId?: string): Promise<Decline[]> {
  const rows = check(await supabase.rpc('razzi_updates', otherId ? { p_other: otherId } : {})) as
    | { photo_id: string; photographer_id: string; subject_id: string; status: 'declined' | 'approved'; decided_at: string }[]
    | null;
  if (!rows?.length) return [];
  const ids = [...new Set(rows.flatMap((r) => [r.photographer_id, r.subject_id]))];
  const people = check(await supabase.from('profiles').select(PROFILE_COLS).in('id', ids)) as Profile[];
  const byId = new Map(people.map((p) => [p.id, p]));
  return rows
    .filter((r) => byId.has(r.photographer_id) && byId.has(r.subject_id))
    .map((r) => ({
      photoId: r.photo_id,
      photographer: byId.get(r.photographer_id)!,
      subject: byId.get(r.subject_id)!,
      status: r.status,
      decidedAt: r.decided_at,
    }));
}

/** "Maya added your razzi to their profile", "Maya declined your razzi" or "You declined Maya's razzi". */
export function declineText(d: Decline, myId: string): string {
  const name = (p: Profile) => p.display_name || p.username;
  if (d.status === 'approved') return `${name(d.subject)} added your razzi to their profile`;
  return d.photographer.id === myId ? `${name(d.subject)} declined your razzi` : `You declined ${name(d.photographer)}’s razzi`;
}

// ---------------------------------------------------------------- Razzin, creators and brands

/** Razzin: razzis of public people you don't follow yet, ranked by mutual friends, friends' photos, brands you follow and likes. */
export async function getRazzin(): Promise<ProfilePhoto[]> {
  const picks = (check(await supabase.rpc('razzin_feed')) ?? []) as { photo_id: string; subject_id: string }[];
  if (!picks.length) return [];
  const rows = check(
    await supabase
      .from('photo_subjects')
      .select(PHOTO_SELECT)
      .in('photo_id', [...new Set(picks.map((p) => p.photo_id))])
      .eq('status', 'approved'),
  ) as any[];
  const byKey = new Map(rows.map(toProfilePhoto).map((p) => [`${p.photoId}:${p.subject.id}`, p]));
  return withImageUrls(picks.map((p) => byKey.get(`${p.photo_id}:${p.subject_id}`)).filter((x): x is ProfilePhoto => !!x));
}

/** Brands you can tag in a razzi, optionally matching a search. Anyone can tag a brand. */
export async function listBrands(query = ''): Promise<Profile[]> {
  let q = supabase.from('profiles').select(PROFILE_COLS).eq('account_type', 'brand').order('username').limit(20);
  const t = query.trim().replace(/^@/, '').replace(/[%_,()]/g, '');
  if (t) q = q.or(`username.ilike.${t}%,display_name.ilike.%${t}%`);
  return check(await q) as Profile[];
}

// ---------------------------------------------------------------- razzis in chat

export type ChatRazzi = {
  photoId: string;
  /** I took it (of them), or they took it (of me). */
  fromMe: boolean;
  status: 'pending' | 'approved' | 'declined' | 'removed';
  createdAt: string;
  decidedAt: string | null;
  mediaType: 'image' | 'video';
  film: boolean;
  /** Gone once declined. */
  imageUrl?: string;
  videoUrl?: string;
};

/** Every razzi between me and one person, oldest first, with where it stands. */
export async function getChatRazzis(myId: string, otherId: string): Promise<ChatRazzi[]> {
  const rows = (check(await supabase.rpc('chat_razzis', { p_other: otherId })) ?? []) as {
    photo_id: string; photographer_id: string; status: ChatRazzi['status']; created_at: string; decided_at: string | null;
    storage_path: string | null; poster_path: string | null; media_type: string; filter: string | null;
  }[];
  const paths = rows.flatMap((r) => [r.storage_path, r.poster_path].filter((p): p is string => !!p));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  return rows
    .map((r) => {
      const video = r.media_type === 'video';
      return {
        photoId: r.photo_id,
        fromMe: r.photographer_id === myId,
        status: r.status,
        createdAt: r.created_at,
        decidedAt: r.decided_at,
        mediaType: video ? ('video' as const) : ('image' as const),
        film: r.filter === 'film',
        imageUrl: (video ? r.poster_path && urls.get(r.poster_path) : r.storage_path && urls.get(r.storage_path)) || undefined,
        videoUrl: video && r.storage_path ? urls.get(r.storage_path) : undefined,
      };
    })
    .reverse();
}

// ---------------------------------------------------------------- film look

/** Marks a razzi I just sent to be shown with the film grain look. */
export async function setPhotoFilter(photoId: string, filter: 'film' | null) {
  check(await supabase.rpc('set_photo_filter', { p_photo_id: photoId, p_filter: filter }));
}

// ---------------------------------------------------------------- rolls

export type Roll = {
  id: string;
  owner: Profile;
  name: string | null;
  shotDate: string | null;
  camera: string | null;
  createdAt: string;
  photoCount: number;
  opened: boolean;
  /** Signed URLs of the first few photos. */
  covers: string[];
  /** Where the owner placed it among their profile photos (null: not moved yet). */
  gridSlot?: number | null;
};

export type RollPhoto = { id: string; url: string; mediaType: 'image' | 'video'; posterUrl: string | null; silent?: boolean };

async function signPaths(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  if (error) throw new Error(error.message);
  for (const d of data) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
  return out;
}

/** One person's rolls, newest first. */
export async function getRolls(ownerId: string): Promise<Roll[]> {
  const rows = check(
    await supabase
      .from('rolls')
      .select(`id, name, shot_date, camera, created_at, grid_slot, owner:profiles!rolls_owner_id_fkey(${PROFILE_COLS}), roll_photos(storage_path, poster_path, position, created_at)`)
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false }),
  ) as any[];
  const withPhotos = rows.filter((r) => r.roll_photos?.length);
  const firstFour = (r: any) =>
    [...r.roll_photos]
      .sort((a: any, b: any) => a.position - b.position || a.created_at.localeCompare(b.created_at))
      .slice(0, 4)
      .map((p: any) => (p.poster_path ?? p.storage_path) as string);
  const urls = await signPaths(withPhotos.flatMap(firstFour));
  return withPhotos.map((r) => ({
    id: r.id,
    owner: r.owner,
    name: r.name,
    shotDate: r.shot_date,
    camera: r.camera,
    createdAt: r.created_at,
    photoCount: r.roll_photos.length,
    opened: true,
    gridSlot: r.grid_slot,
    covers: firstFour(r).map((p: string) => urls.get(p)).filter((u: string | undefined): u is string => !!u),
  }));
}

/** Rolls this week from people I follow, unopened ones first. */
/** Save where each of your rolls sits on your profile. */
export async function setRollSlots(slots: { id: string; slot: number }[]): Promise<void> {
  await Promise.all(slots.map(async ({ id, slot }) => check(await supabase.from('rolls').update({ grid_slot: slot }).eq('id', id))));
}

export async function getRollsFeed(): Promise<Roll[]> {
  const rows = (check(await supabase.rpc('rolls_feed')) ?? []) as {
    roll_id: string; owner_id: string; name: string | null; shot_date: string | null; camera: string | null;
    created_at: string; photo_count: number; opened: boolean; cover_paths: string[];
  }[];
  if (!rows.length) return [];
  const owners = check(await supabase.from('profiles').select(PROFILE_COLS).in('id', [...new Set(rows.map((r) => r.owner_id))])) as Profile[];
  const byId = new Map(owners.map((p) => [p.id, p]));
  const urls = await signPaths(rows.flatMap((r) => r.cover_paths));
  const rolls = rows
    .filter((r) => byId.has(r.owner_id))
    .map((r) => ({
      id: r.roll_id,
      owner: byId.get(r.owner_id)!,
      name: r.name,
      shotDate: r.shot_date,
      camera: r.camera,
      createdAt: r.created_at,
      photoCount: r.photo_count,
      opened: r.opened,
      covers: r.cover_paths.map((p) => urls.get(p)).filter((u): u is string => !!u),
    }));
  return [...rolls.filter((r) => !r.opened), ...rolls.filter((r) => r.opened)];
}

export async function getRoll(rollId: string): Promise<{ roll: Omit<Roll, 'covers' | 'opened' | 'photoCount'>; photos: RollPhoto[] } | null> {
  const r = check(
    await supabase
      .from('rolls')
      .select(`id, name, shot_date, camera, created_at, owner:profiles!rolls_owner_id_fkey(${PROFILE_COLS}), roll_photos(id, storage_path, poster_path, media_type, silent, position, created_at)`)
      .eq('id', rollId)
      .maybeSingle(),
  ) as any;
  if (!r) return null;
  const sorted = [...(r.roll_photos ?? [])].sort((a: any, b: any) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const urls = await signPaths(sorted.flatMap((p: any) => [p.storage_path, p.poster_path].filter(Boolean)));
  return {
    roll: { id: r.id, owner: r.owner, name: r.name, shotDate: r.shot_date, camera: r.camera, createdAt: r.created_at },
    photos: sorted
      .map((p: any) => ({ id: p.id, url: urls.get(p.storage_path) ?? '', mediaType: p.media_type ?? 'image', posterUrl: p.poster_path ? (urls.get(p.poster_path) ?? null) : null, silent: !!p.silent }))
      .filter((p) => p.url),
  };
}

/** Remembers that I opened a roll, so the feed dims it. */
export async function markRollOpened(myId: string, rollId: string) {
  await supabase.from('roll_opens').upsert({ user_id: myId, roll_id: rollId }, { onConflict: 'user_id,roll_id', ignoreDuplicates: true });
}

/** Makes a roll from photos already uploaded to my rolls folder. */
export async function createRoll(
  myId: string,
  details: { name: string; shotDate: string; camera: string },
  items: { path: string; posterPath: string | null; mediaType: 'image' | 'video'; silent?: boolean }[],
): Promise<string> {
  const clean = (v: string) => v.trim() || null;
  const roll = check(
    await supabase
      .from('rolls')
      .insert({ owner_id: myId, name: clean(details.name), shot_date: clean(details.shotDate), camera: clean(details.camera) })
      .select('id')
      .single(),
  ) as { id: string };
  check(
    await supabase
      .from('roll_photos')
      .insert(items.map((it, position) => ({ roll_id: roll.id, storage_path: it.path, poster_path: it.posterPath, media_type: it.mediaType, silent: it.mediaType === 'video' && !!it.silent, position }))),
  );
  return roll.id;
}

export async function deleteRoll(rollId: string) {
  const photos = (check(await supabase.from('roll_photos').select('storage_path, poster_path').eq('roll_id', rollId)) ?? []) as { storage_path: string; poster_path: string | null }[];
  check(await supabase.from('rolls').delete().eq('id', rollId));
  if (photos.length) await supabase.storage.from(PHOTO_BUCKET).remove(photos.flatMap((p) => [p.storage_path, p.poster_path].filter((x): x is string => !!x)));
}

// ---------------------------------------------------------------- contacts

/**
 * People on Razzi whose sign-in email is in your contacts. Only SHA-256 hashes
 * of the addresses leave the phone, never the addresses themselves.
 */
export async function matchContacts(emails: string[]): Promise<SearchResult[]> {
  const { digestStringAsync, CryptoDigestAlgorithm } = await import('expo-crypto');
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@')))].slice(0, 3000);
  if (!clean.length) return [];
  const hashes = await Promise.all(clean.map((e) => digestStringAsync(CryptoDigestAlgorithm.SHA256, e)));
  return (check(await supabase.rpc('match_contacts', { p_hashes: hashes })) ?? []) as SearchResult[];
}
