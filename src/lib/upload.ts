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

/** A still from the start of the clip, shown in grids and before it plays. */
async function videoPoster(uri: string): Promise<ArrayBuffer> {
  const player = createVideoPlayer(uri);
  try {
    const [thumb] = await player.generateThumbnailsAsync([0], { maxWidth: MAX_WIDTH });
    const rendered = await ImageManipulator.manipulate(thumb).renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    return await new File(saved.uri).arrayBuffer();
  } finally {
    player.release();
  }
}

/** Sends a short video. Same rules as a photo: 5 minutes, people you follow, their approval. */
async function sendVideo(video: CapturedPhoto, myId: string, subjectIds: string[], caption: string): Promise<string> {
  const bytes = await new File(safeUri(video.uri)).arrayBuffer();
  const sha256 = toHex(await digest(CryptoDigestAlgorithm.SHA256, bytes));
  const poster = await videoPoster(video.uri);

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

export type RollItem = { uri: string; mediaType: 'image' | 'video' };
export type UploadedRollItem = { path: string; posterPath: string | null; mediaType: 'image' | 'video' };

/** Uploads a roll video (it plays muted) and a still from its start for covers. */
export async function uploadRollMedia(myId: string, item: RollItem): Promise<UploadedRollItem> {
  if (item.mediaType === 'image') return { path: await uploadRollPhoto(myId, item.uri), posterPath: null, mediaType: 'image' };
  const isMov = /\.mov$/i.test(item.uri);
  const path = `${myId}/rolls/${randomUUID()}.${isMov ? 'mov' : 'mp4'}`;
  const posterPath = `${path}.jpg`;
  const bucket = supabase.storage.from(PHOTO_BUCKET);
  const bytes = await new File(safeUri(item.uri)).arrayBuffer();
  const up = await bucket.upload(path, bytes, { contentType: isMov ? 'video/quicktime' : 'video/mp4' });
  if (up.error) throw new Error(up.error.message);
  const upPoster = await bucket.upload(posterPath, await videoPoster(item.uri), { contentType: 'image/jpeg' });
  if (upPoster.error) {
    await bucket.remove([path]);
    throw new Error(upPoster.error.message);
  }
  return { path, posterPath, mediaType: 'video' };
}
