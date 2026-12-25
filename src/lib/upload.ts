import { CryptoDigestAlgorithm, digest, randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createVideoPlayer } from 'expo-video';

import { PHOTO_BUCKET, supabase } from './supabase';
import type { CapturedPhoto } from './types';

/**
 * Photo-picker paths can hold spaces or accented letters (e.g. "IMG_3518 2.jpeg"), which the native
 * image and file code can't read as a web-style address. Percent-encode the path once so it always can.
 */
export function safeUri(uri: string): string {
  const m = /^(file:\/\/)(.*)$/.exec(uri);
  const scheme = m ? m[1] : uri.startsWith('/') ? 'file://' : '';
  if (!scheme) return uri; // ph://, https:// and friends are left alone
  const path = m ? m[2] : uri;
  let decoded = path;
  try {
    decoded = decodeURI(path);
  } catch {
    // already raw
  }
  return scheme + encodeURI(decoded);
}

const MAX_WIDTH = 1600;

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sends a photo to the people in it. The server re-checks the 5-minute rule
 * and that you follow everyone tagged; its error message is shown to the user.
 */
export async function sendPhoto(photo: CapturedPhoto, myId: string, subjectIds: string[], caption = '') {
  const id = photo.mediaType === 'video' ? await sendVideo(photo, myId, subjectIds, caption) : await sendImage(photo, myId, subjectIds, caption);
  // The film look is a setting on the razzi; the file itself stays untouched.
  if (photo.film && id) await supabase.rpc('set_photo_filter', { p_photo_id: id, p_filter: 'film' });
  // Posted without sound: everyone sees it muted.
  if (photo.silent && photo.mediaType === 'video' && id) await supabase.rpc('set_photo_silent', { p_photo_id: id, p_silent: true });
}

async function sendImage(photo: CapturedPhoto, myId: string, subjectIds: string[], caption: string): Promise<string> {
  // Fingerprint the original so the same photo can't be posted twice.
  const original = await new File(safeUri(photo.uri)).arrayBuffer();
  const sha256 = toHex(await digest(CryptoDigestAlgorithm.SHA256, original));

  // Re-encode: shrinks the file and drops EXIF metadata such as GPS location.
  const rendered = await ImageManipulator.manipulate(safeUri(photo.uri))
    .resize({ width: MAX_WIDTH })
    .renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const bytes = await new File(saved.uri).arrayBuffer();

  const path = `${myId}/${randomUUID()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (uploadError) throw new Error(uploadError.message);

  const { data, error } = await supabase.rpc('submit_photo', {
    p_storage_path: path,
    p_sha256: sha256,
    p_source: photo.source,
    p_taken_at: new Date(photo.takenAt).toISOString(),
    p_subject_ids: subjectIds,
    p_caption: caption.trim() || null,
    p_media_type: 'image',
  });
  if (error) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    throw new Error(error.message);
  }
  return data as string;
}

/** The longest clip Razzi records or accepts, in seconds. */
export const MAX_VIDEO_SECONDS = 15;

/** Waits (up to `ms`) until the player has opened the file, so thumbnails can be made. */
function whenReady(player: ReturnType<typeof createVideoPlayer>, ms = 6000): Promise<void> {
  if (player.status === 'readyToPlay') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const timer = setTimeout(done, ms);
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay' || status === 'error') done();
    });
  });
}

/**
 * A still from the start of the clip, shown in grids and before it plays.
 * Returns null if the phone couldn't make one (the video still uploads).
 */
async function videoPoster(uri: string): Promise<ArrayBuffer | null> {
  const player = createVideoPlayer(safeUri(uri));
  try {
    await whenReady(player);
    let thumbs = await player.generateThumbnailsAsync([0.1], { maxWidth: MAX_WIDTH }).catch(() => []);
    if (!thumbs?.length) thumbs = await player.generateThumbnailsAsync([0], { maxWidth: MAX_WIDTH }).catch(() => []);
    const thumb = thumbs?.[0];
    if (!thumb) return null;
    const rendered = await ImageManipulator.manipulate(thumb).renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    return await new File(saved.uri).arrayBuffer();
  } catch (e) {
    console.warn('video poster failed', e);
    return null;
  } finally {
    player.release();
  }
}

/** Sends a short video. Same rules as a photo: 5 minutes, people you follow, their approval. */
async function sendVideo(video: CapturedPhoto, myId: string, subjectIds: string[], caption: string): Promise<string> {
  const bytes = await new File(safeUri(video.uri)).arrayBuffer();
  const sha256 = toHex(await digest(CryptoDigestAlgorithm.SHA256, bytes));
  const poster = await videoPoster(video.uri);
  if (!poster) throw new Error("Couldn't read that video. Try recording it again.");

  const isMov = /\.mov$/i.test(video.uri);
  const path = `${myId}/${randomUUID()}.${isMov ? 'mov' : 'mp4'}`;
  const posterPath = `${path}.jpg`;
  const bucket = supabase.storage.from(PHOTO_BUCKET);

  const up = await bucket.upload(path, bytes, { contentType: isMov ? 'video/quicktime' : 'video/mp4' });
  if (up.error) throw new Error(up.error.message);
  const upPoster = await bucket.upload(posterPath, poster, { contentType: 'image/jpeg' });
  if (upPoster.error) {
    await bucket.remove([path]);
    throw new Error(upPoster.error.message);
  }

  const { data, error } = await supabase.rpc('submit_photo', {
    p_storage_path: path,
    p_sha256: sha256,
    p_source: video.source,
    p_taken_at: new Date(video.takenAt).toISOString(),
    p_subject_ids: subjectIds,
    p_caption: caption.trim() || null,
    p_media_type: 'video',
    p_duration_ms: Math.max(1, Math.round(video.durationMs ?? 0)),
  });
  if (error) {
    await bucket.remove([path, posterPath]);
    throw new Error(error.message);
  }
  return data as string;
}

/** Uploads one photo for a roll into my rolls folder and returns its storage path. Any photo, any age. */
export async function uploadRollPhoto(myId: string, uri: string): Promise<string> {
  // Re-encode: shrinks the file and drops EXIF metadata such as GPS location.
  const rendered = await ImageManipulator.manipulate(safeUri(uri)).resize({ width: MAX_WIDTH }).renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const bytes = await new File(saved.uri).arrayBuffer();
  const path = `${myId}/rolls/${randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

export type RollItem = { uri: string; mediaType: 'image' | 'video'; silent?: boolean };
export type UploadedRollItem = { path: string; posterPath: string | null; mediaType: 'image' | 'video'; silent?: boolean };

/** Uploads a roll video (it plays muted) and a still from its start for covers. */
export async function uploadRollMedia(myId: string, item: RollItem): Promise<UploadedRollItem> {
  if (item.mediaType === 'image') return { path: await uploadRollPhoto(myId, item.uri), posterPath: null, mediaType: 'image' };
  const isMov = /\.mov$/i.test(item.uri);
  const path = `${myId}/rolls/${randomUUID()}.${isMov ? 'mov' : 'mp4'}`;
  const bucket = supabase.storage.from(PHOTO_BUCKET);
  const bytes = await new File(safeUri(item.uri)).arrayBuffer();
  const up = await bucket.upload(path, bytes, { contentType: isMov ? 'video/quicktime' : 'video/mp4' });
  if (up.error) throw new Error(up.error.message);
  // The cover still is nice to have: if the phone can't make one, the video goes up without it.
  const poster = await videoPoster(item.uri);
  if (!poster) return { path, posterPath: null, mediaType: 'video', silent: item.silent };
  const posterPath = `${path}.jpg`;
  const upPoster = await bucket.upload(posterPath, poster, { contentType: 'image/jpeg' });
  return { path, posterPath: upPoster.error ? null : posterPath, mediaType: 'video', silent: item.silent };
}
